// Profiles describe the decisions a learner actually sees. All inputs have already
// passed the reference solver's file, collection and trace limits.
const unique = (values) => new Set(values).size;
const runs = (series) => series.filter((x, i) => i === 0 || x !== series[i - 1]).length;

function study(doc, result) {
  const { algorithm, input } = doc, { trace, answer } = result;
  const foils = new Set(), add = (...values) => values.forEach((n) => foils.add(n));
  let series, variety, label;
  if (algorithm === 'binary-search') {
    const indices = trace.map((f) => f.active[0]);
    series = indices.map((i) => Math.sign(input.target - input.values[i]));
    variety = unique(input.values.slice(1).map((v, i) => v - input.values[i]));
    label = 'distinct gaps between successive values';
    add(...indices, indices.length, input.values.filter((v) => v < input.target).length);
  } else if (algorithm === 'insertion-sort') {
    series = input.values.slice(1).map((v, i) => input.values.slice(0, i + 1).filter((k) => k > v).length);
    variety = unique(input.values);
    label = 'distinct key values';
    const last = input.values.at(-1);
    add(
      ...series,
      result.metrics.shifts,
      input.values.length - 1 - answer,
      input.values.slice(0, -1).filter((v) => v >= last).length,
    );
  } else if (algorithm === 'union-find' || algorithm === 'interval-schedule') {
    const union = algorithm === 'union-find';
    series = trace.map((f) =>
      union ? Number(f.move.includes('join two')) : Number(f.move.startsWith('Select'))
    );
    variety = runs(series);
    label = union ? 'runs of merge or redundant requests' : 'runs of select or skip decisions';
    add(series.length, series.length - answer);
    if (union) {
      const names = unique(input.pairs.flat());
      add(names, names - answer, ...trace.at(-1).cells.map((group) => group.split(' ').length));
    } else {
      // Count selections under two tempting alternatives: strict separation,
      // and earliest start (with earliest finish breaking an equal start).
      for (const byStart of [true, false]) {
        const intervals = [...input.intervals].sort(([a, b], [c, d]) =>
          byStart ? a - c || b - d : b - d || a - c
        );
        let end = -1, count = 0;
        for (const [a, b] of intervals) {
          if (byStart ? a >= end : a > end) {
            end = b;
            count++;
          }
        }
        add(count);
      }
      add(unique(input.intervals.map(([, b]) => b)));
    }
  } else {
    const weighted = algorithm === 'dijkstra', { edges, start, goal } = input;
    const nodes = [...new Set(edges.flatMap(([a, b]) => [a, b]))];
    const weights = [], costs = new Map([[start, 0]]);
    series = [];
    for (const frame of trace) {
      const examine = /^Examine (.) → (.)\./.exec(frame.move);
      if (!examine) {
        series.push('visit');
        continue;
      }
      const [, u, v] = examine, weight = edges.find(([a, b]) => a === u && b === v)[2] ?? 1;
      const offered = costs.get(u) + weight, prior = costs.get(v) ?? Infinity;
      series.push(
        prior === Infinity
          ? 'discover'
          : offered < prior
          ? 'improve'
          : !weighted && offered === prior
          ? 'another shortest'
          : 'keep',
      );
      costs.set(v, Math.min(prior, offered));
      weights.push(weight);
      if (weighted) add(weight, offered);
    }
    variety = weighted
      ? unique(weights)
      : unique(nodes.map((v) =>
        edges.filter(([, b]) => b === v).length + '/' + edges.filter(([a]) => a === v).length
      ));
    label = weighted ? 'distinct examined edge costs' : 'distinct incoming/outgoing degree pairs';
    if (!weighted) {
      add(
        result.metrics.routes,
        answer + 1,
        ...costs.values(),
        series.filter((s) => s === 'visit').length - 1,
      );
    }
  }
  foils.delete(answer);
  return { series, variety, label, foils };
}
export function groundedChoices(doc, result) {
  return study(doc, result).foils;
}
export function qualityProfile(doc, result, distance = 0) {
  return { algorithm: doc.algorithm, distance, ...study(doc, result) };
}
export function decisionDistance(left, right) {
  let row = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (const a of left) {
    const next = [row[0] + 1];
    for (let j = 0; j < right.length; j++) {
      next.push(Math.min(next[j] + 1, row[j + 1] + 1, row[j] + Number(a !== right[j])));
    }
    row = next;
  }
  return Math.floor(100 * row.at(-1) / Math.max(left.length, right.length, 1));
}
export function enforceQuality(doc, result, profile, limits, existing) {
  function atLeast(value, minimum, label) {
    if (value < minimum) {
      throw new Error(
        value + ' ' + label + ', this slot needs at least ' + minimum +
          ' (' + (minimum - value) + ' more)',
      );
    }
  }
  atLeast(result.trace.length, limits.moves, 'trace moves');
  atLeast(profile.variety, limits.variety, profile.label);
  atLeast(
    doc.question.answers.filter((n) => profile.foils.has(n)).length,
    limits.grounded,
    'grounded wrong choices',
  );
  for (const { name, profile: peer } of existing) {
    if (peer.algorithm !== profile.algorithm) continue;
    const distance = decisionDistance(profile.series, peer.series);
    atLeast(distance, Math.max(limits.distance, peer.distance), 'percent decision distance from ' + name);
  }
}
