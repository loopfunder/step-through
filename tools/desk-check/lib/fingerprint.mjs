// Only called after input validation. Produce exact strings rather than short hashes.
function ranks(numbers) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  return (v) => sorted.indexOf(v);
}
function graphKey({ start, goal, edges: original }) {
  let unit = 1;
  if (original[0].length === 3) {
    // A positive change of units preserves every path comparison. Search the
    // 30 possible divisors once before trying vertex permutations.
    for (let d = 30; d > 1; d--) {
      if (original.every((edge) => edge[2] % d === 0)) {
        unit = d;
        break;
      }
    }
  }
  const edges = original.map(([a, b, w]) => [a, b, w === undefined ? '' : w / unit]);
  const others = [...new Set(edges.flatMap(([a, b]) => [a, b]))].filter((n) => n !== start && n !== goal);
  const labels = new Map([[start, 0], [goal, 1]]);
  let best;
  function visit(rest) {
    if (!rest.length) {
      const key = edges.map(([a, b, w]) => [labels.get(a), labels.get(b), w].join(',')).sort().join(
        ';',
      );
      if (best === undefined || key < best) best = key;
      return;
    }
    for (const v of rest) {
      labels.set(v, labels.size);
      visit(rest.filter((u) => u !== v));
      labels.delete(v);
    }
  }
  visit(others); // at most 5! leaves
  return best;
}
function unionKey(pairs) {
  // First appearances determine the next integer. Only a pair of unseen names
  // has two possible orientations. Seven vertices allow at most three such forks.
  function suffix(i, names) {
    if (i === pairs.length) return '';
    const [a, b] = pairs[i];
    function take(u, v) {
      const ids = new Map(names);
      for (const n of [u, v]) if (!ids.has(n)) ids.set(n, ids.size);
      return [ids.get(u), ids.get(v)].sort().join('') + ';' + suffix(i + 1, ids);
    }
    const forward = take(a, b);
    if (names.has(a) || names.has(b)) return forward;
    const reverse = take(b, a);
    return forward < reverse ? forward : reverse;
  }
  return suffix(0, new Map());
}
export function fingerprint(algorithm, input) {
  let key;
  switch (algorithm) {
    case 'binary-search':
    case 'insertion-sort': {
      const values = algorithm === 'binary-search' ? [...input.values, input.target] : input.values;
      key = values.map(ranks(values)).join(',');
      break;
    }
    case 'interval-schedule': {
      const rank = ranks(input.intervals.flat());
      key = input.intervals.map((p) => p.map(rank).join(',')).sort().join(';');
      break;
    }
    case 'union-find':
      key = unionKey(input.pairs);
      break;
    default:
      key = graphKey(input);
  }
  return algorithm + '|' + key;
}
