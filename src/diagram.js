// Input illustrations. Each full-size plate includes a text equivalent in main.js.
const ns = 'http://www.w3.org/2000/svg';
function shape(parent, tag, attrs = {}, text) {
  const el = parent.ownerDocument.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
}
let serial = 0;
export function diagram({ input, algorithm }, doc = document, markerId, compact = false) {
  const svg = doc.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 350 180');
  svg.setAttribute('aria-hidden', 'true');
  const ink = '#213d36', accent = '#bc4520', paper = '#fffdf5';
  function type(x, y, t, attrs = {}) {
    return shape(svg, 'text', { x, y, 'text-anchor': 'middle', fill: ink, ...attrs }, t);
  }
  if (input.edges) {
    const { start, goal, edges } = input;
    const nodes = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const depth = new Map([[start, 0]]);
    for (let i = 0; i < nodes.length; i++) {
      for (const [a, b] of edges) {
        if (depth.has(a)) depth.set(b, Math.max(depth.get(b) ?? 0, depth.get(a) + 1));
      }
    }
    const positions = {};
    for (const name of nodes) {
      const d = depth.get(name), layer = nodes.filter((n) => depth.get(n) === d);
      positions[name] = [
        30 + 290 * d / depth.get(goal),
        94 + (layer.indexOf(name) - (layer.length - 1) / 2) * Math.min(76, 116 / layer.length),
      ];
    }
    const arrow = markerId ?? 'arrow-' + (++serial);
    const marker = shape(shape(svg, 'defs'), 'marker', {
      id: arrow,
      viewBox: '0 0 8 8',
      refX: 7,
      refY: 4,
      markerWidth: 6,
      markerHeight: 6,
      orient: 'auto',
    });
    shape(marker, 'path', { d: 'M0 0 L8 4 L0 8 Z', fill: ink });
    const costs = [];
    for (const [a, b, w] of edges) {
      const [ax, ay] = positions[a], [bx, by] = positions[b];
      const long = depth.get(b) - depth.get(a) > 1;
      const cx = (ax + bx) / 2, middle = (ay + by) / 2;
      const between = nodes.filter(name => positions[name][0] > ax && positions[name][0] < bx);
      const clearance = Math.min(ay, by, ...between.map(name => positions[name][1])) - 36;
      const cy = long ? 2 * Math.max(18, clearance) - middle : middle;
      const left = Math.hypot(cx - ax, cy - ay), right = Math.hypot(bx - cx, by - cy);
      const x1 = ax + 15 * (cx - ax) / left, y1 = ay + 15 * (cy - ay) / left;
      const x2 = bx - 19 * (bx - cx) / right, y2 = by - 19 * (by - cy) / right;
      shape(svg, 'path', {
        d: 'M' + x1 + ' ' + y1 + ' Q' + cx + ' ' + cy + ' ' + x2 + ' ' + y2,
        fill: 'none',
        stroke: ink,
        'stroke-width': 1.8,
        'marker-end': 'url(#' + arrow + ')',
      });
      if (w !== undefined) {
        const x = (x1 + 2 * cx + x2) / 4, y = (y1 + 2 * cy + y2) / 4;
        costs.push({ x, y, w });
      }
    }
    const costWidth = compact ? 26 : 20, costHeight = compact ? 21 : 18;
    const costsOverlap = costs.some(({ x, y }, i) =>
      costs.slice(0, i).some((other) => Math.abs(x - other.x) < costWidth && Math.abs(y - other.y) < costHeight)
    );
    if (costsOverlap) {
      // The lesson opens its exact edge list when the diagram cannot label costs clearly.
      svg.setAttribute('data-costs-overlap', '');
    } else {
      for (const { x, y, w } of costs) {
        shape(svg, 'rect', {
          x: x - costWidth / 2, y: y - costHeight / 2, width: costWidth, height: costHeight, rx: 4, fill: paper,
        });
        type(x, y + 4, w, { 'font-size': compact ? 19 : 13, fill: accent });
      }
    }
    for (const name of nodes) {
      const [x, y] = positions[name], endpoint = name === start || name === goal;
      shape(svg, 'circle', {
        cx: x,
        cy: y,
        r: 15,
        fill: endpoint ? ink : paper,
        stroke: ink,
        'stroke-width': 2,
      });
      type(x, y + 5, name, { fill: endpoint ? paper : ink, 'font-weight': 700, 'font-size': compact ? 22 : 16 });
      if (endpoint) {
        type(x, y + 32, name === start ? 'START' : 'GOAL', { 'font-size': compact ? 14 : 9, 'letter-spacing': 1 });
      }
    }
  } else if (input.values) {
    const vals = input.values, min = Math.min(...vals), max = Math.max(...vals), w = 288 / vals.length;
    for (const [i, v] of vals.entries()) {
      const h = 18 + 70 * (v - min) / Math.max(1, max - min), x = 31 + w * i;
      shape(svg, 'rect', {
        x: x + 2,
        y: 125 - h,
        width: w - 4,
        height: h,
        rx: 2,
        fill: algorithm === 'insertion-sort' && i === vals.length - 1 ? accent : '#648779',
      });
      type(x + w / 2, 146, v, { 'font-size': compact ? Math.min(20, w * .65) : 13 });
    }
    shape(svg, 'line', { x1: 24, x2: 326, y1: 127, y2: 127, stroke: ink });
    if (algorithm === 'binary-search') type(175, 165, 'target ' + input.target, { 'font-size': compact ? 18 : 12 });
  } else if (input.intervals) {
    const max = Math.max(...input.intervals.flat()), dy = 145 / input.intervals.length;
    input.intervals.forEach(([a, b], i) => {
      const y = 18 + i * dy;
      shape(svg, 'line', {
        x1: 20 + a / max * 300,
        x2: 20 + b / max * 300,
        y1: y,
        y2: y,
        stroke: i % 2 ? ink : accent,
        'stroke-width': Math.min(7, dy - 2),
      });
    });
  } else {
    input.pairs.forEach(([a, b], i) => {
      const x = 44 + i % 4 * 85, y = 44 + Math.floor(i / 4) * 43;
      shape(svg, 'rect', { x: x - 30, y: y - 17, width: 60, height: 30, rx: 4, fill: paper, stroke: ink });
      type(x, y + 3, a + ' + ' + b, { 'font-size': compact ? 19 : 13 });
    });
  }
  return svg;
}
export function describeInput({ input: x }) {
  if (x.values) {
    return 'Array [' + x.values.join(', ') + '].' +
      (x.target !== undefined ? ' Search for ' + x.target + '.' : '');
  }
  if (x.edges) {
    return 'Start ' + x.start + ', goal ' + x.goal + '. Directed edges: ' + x.edges.map(([a, b, w]) =>
      a + ' → ' + b + (w !== undefined ? ' (cost ' + w + ')' : '')
    ).join(', ') + '.';
  }
  if (x.pairs) return 'Union requests in order: ' + x.pairs.map((p) => p.join(' + ')).join(', ') + '.';
  return 'Intervals include the start and exclude the end: ' +
    x.intervals.map(([a, b]) => '[' + a + ', ' + b + ')').join(', ') + '.';
}
