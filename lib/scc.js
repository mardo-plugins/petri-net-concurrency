// Iterative Tarjan. Component IDs are assigned in reverse topological order.
export function components(graph) {
  const n = graph.length, seen = new Int32Array(n), low = new Int32Array(n)
  const group = new Int32Array(n).fill(-1), active = [], dfs = []
  let clock = 0, count = 0
  function enter(v) {
    low[v] = seen[v] = ++clock
    active.push(v)
    dfs.push({v, next:0})
  }
  for (let root = 0; root < n; root++) {
    if (seen[root]) continue
    enter(root)
    while (dfs.length) {
      const frame = dfs[dfs.length - 1], v = frame.v
      if (frame.next < graph[v].length) {
        const w = graph[v][frame.next++]
        if (!seen[w]) enter(w)
        else if (group[w] < 0) low[v] = Math.min(low[v], seen[w])
        continue
      }
      dfs.pop()
      if (low[v] === seen[v]) {
        let w
        do { w = active.pop(); group[w] = count } while (w !== v)
        count++
      }
      if (dfs.length) {
        const u = dfs[dfs.length - 1].v
        low[u] = Math.min(low[u], low[v])
      }
    }
  }
  return {group:Array.from(group), count}
}
