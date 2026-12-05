// Road network as a graph: OSM ways share nodes at junctions, so identical coordinates join them.
const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service']);
const WALK = new Set(['footway', 'stairs', 'primary', 'secondary', 'residential', 'living_street', 'unclassified', 'tertiary', 'service']);
export const ROAD_KINDS = { car: CAR, walk: WALK };

/** roads: [[kind, width, flat]] → { nodes: [{ x, z, adj: [{ to, w }] }], nearest(x, z), path(a, b) } */
export function buildRoadGraph(roads, kinds) {
  const nodes = [];
  const index = new Map();
  const nodeAt = (x, z) => {
    const key = `${x.toFixed(1)},${z.toFixed(1)}`;
    let id = index.get(key);
    if (id === undefined) { id = nodes.length; nodes.push({ x, z, adj: [] }); index.set(key, id); }
    return id;
  };
  for (const [kind, width, flat] of roads) {
    if (!kinds.has(kind)) continue;
    let prev = nodeAt(flat[0], flat[1]);
    for (let i = 2; i < flat.length; i += 2) {
      const cur = nodeAt(flat[i], flat[i + 1]);
      if (cur !== prev && !nodes[prev].adj.some((e) => e.to === cur)) {
        nodes[prev].adj.push({ to: cur, w: width });
        nodes[cur].adj.push({ to: prev, w: width });
      }
      prev = cur;
    }
  }

  // keep only the largest connected network for lookups, so every route can be driven
  const comp = new Int32Array(nodes.length).fill(-1);
  let mainComp = 0, mainSize = 0;
  for (let i = 0, c = 0; i < nodes.length; i++) {
    if (comp[i] >= 0) continue;
    const stack = [i];
    let size = 0;
    comp[i] = c;
    while (stack.length) {
      const cur = stack.pop();
      size++;
      for (const e of nodes[cur].adj) if (comp[e.to] < 0) { comp[e.to] = c; stack.push(e.to); }
    }
    if (size > mainSize) { mainSize = size; mainComp = c; }
    c++;
  }
  const main = [];
  nodes.forEach((n, i) => { if (comp[i] === mainComp) main.push(i); });

  const CELL = 100;
  const grid = new Map();
  main.forEach((i) => {
    const n = nodes[i];
    const k = `${Math.floor(n.x / CELL)},${Math.floor(n.z / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });

  /** Closest node to (x, z); searches outward ring by ring. */
  function nearest(x, z) {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let best = -1, bd = Infinity;
    for (let r = 0; r < 40 && best < 0; r++) {
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const id of grid.get(`${cx + i},${cz + j}`) ?? []) {
          const d = Math.hypot(nodes[id].x - x, nodes[id].z - z);
          if (d < bd) { bd = d; best = id; }
        }
      }
    }
    return best;
  }

  /** A* shortest route as a list of node ids, or null if the two are not connected. */
  function path(from, to) {
    if (from < 0 || to < 0) return null;
    const h = (i) => Math.hypot(nodes[i].x - nodes[to].x, nodes[i].z - nodes[to].z);
    const g = new Map([[from, 0]]), came = new Map(), open = [[h(from), from]], done = new Set();
    while (open.length) {
      // shortcut: linear scan for the minimum, fine for a town-sized graph; use a heap for a city
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
      const [, cur] = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (cur === to) {
        const out = [cur];
        while (came.has(out[0])) out.unshift(came.get(out[0]));
        return out;
      }
      if (done.has(cur)) continue;
      done.add(cur);
      for (const { to: nb } of nodes[cur].adj) {
        const cost = g.get(cur) + Math.hypot(nodes[nb].x - nodes[cur].x, nodes[nb].z - nodes[cur].z);
        if (cost < (g.get(nb) ?? Infinity)) { g.set(nb, cost); came.set(nb, cur); open.push([cost + h(nb), nb]); }
      }
    }
    return null;
  }

  return { nodes, main, nearest, path };
}
