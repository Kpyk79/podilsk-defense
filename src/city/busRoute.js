// Bus routing rule, kept free of browser-only imports so it can be tested.
export const WIDE = 9; // m: main and secondary streets

/** At a junction: a main street if there is one (not the way back), otherwise any street. */
export function busNext(nodes, bus) {
  const adj = nodes[bus.b].adj;
  if (adj.length === 1) return adj[0];
  const fwd = adj.filter((e) => e.to !== bus.a);
  const wide = fwd.filter((e) => e.w >= WIDE);
  const pool = wide.length ? wide : fwd.length ? fwd : adj;
  return pool[Math.floor(Math.random() * pool.length)];
}
