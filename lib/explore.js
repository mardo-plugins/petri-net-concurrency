import {advance, enabledAt, omega, replay} from './net.js'
import {components} from './scc.js'
import {invariants, verifyConservation} from './invariants.js'

function positive(n) {
  if (!Number.isSafeInteger(n) || n < 1) throw Error('Expected a positive exploration limit')
  return n
}
export function traceTo(net,nodes,id) {
  const path = []
  while (nodes[id].parent >= 0) {
    path.push(net.transitions[nodes[id].via])
    id = nodes[id].parent
  }
  return path.reverse()
}

// In a finite graph every state reaches a bottom SCC. A transition is live
// precisely when each bottom SCC contains a state that enables it.
function classify(net,nodes,edges) {
  const graph = nodes.map(() => [])
  for (const {from,to} of edges) graph[from].push(to)
  const {group,count} = components(graph)
  const terminal = Array(count).fill(true)
  for (const {from,to} of edges) if (group[from] !== group[to]) terminal[group[from]] = false
  const seen = net.transitions.map(() => new Set())
  nodes.forEach((node,i) => {
    for (const t of node.enabled) seen[t].add(group[i])
  })
  const dead = net.transitions.filter((_,t) => !seen[t].size)
  const live = net.transitions.filter((_,t) => terminal.every((bottom,g) => !bottom || seen[t].has(g)))
  return {group, count, reversible:count === 1, dead, live, allLive:live.length === net.transitions.length}
}

export function reachability(net,{stateLimit=2048, edgeLimit=65536, deadline=Infinity}={}) {
  positive(stateLimit); positive(edgeLimit)
  const nodes = [{marking:net.initial.slice(), parent:-1, via:-1}]
  const ids = new Map([[net.initial.join(','),0]])
  const edges = [], deadlocks = []
  let reason = null
  search: for (let from=0; from<nodes.length; from++) {
    if (Date.now() >= deadline) { reason = 'time'; break }
    const node = nodes[from], enabled = []
    for (let t=0; t<net.transitions.length; t++) {
      if (!enabledAt(net,node.marking,t)) continue
      enabled.push(t)
      if (edges.length >= edgeLimit) { reason = 'edges'; break search }
      const marking = advance(net,node.marking,t), key = marking.join(',')
      let to = ids.get(key)
      if (to === undefined) {
        if (nodes.length >= stateLimit) { reason = 'states'; continue }
        to = nodes.length
        ids.set(key,to)
        nodes.push({marking, parent:from, via:t})
      }
      edges.push({from,to,t})
    }
    node.enabled = enabled
    if (!enabled.length) deadlocks.push({id:from, marking:node.marking, trace:traceTo(net,nodes,from)})
  }
  // Even on a partial graph a deadlock disables every transition forever.
  // A deadlock distinct from M0 also has no path back to M0.
  const properties = reason ? {group:null,count:null,dead:null,
    reversible:deadlocks.some(d => d.id !== 0) ? false : null,
    live:deadlocks.length ? [] : null, allLive:deadlocks.length ? false : null} :
    classify(net,nodes,edges)
  return {nodes,edges,complete:!reason,reason,deadlocks,
    deadlockFree:deadlocks.length ? false : reason ? null : true,...properties}
}

function equal(a,b) { return a.every((v,i) => v === b[i]) }
function atLeast(a,b) {
  return a.every((v,i) => v === omega || (b[i] !== omega && v >= b[i]))
}

// A path may be pumped only when it covers one of its own ancestors.
// Recheck earlier ancestors whenever an increased component becomes ω.
function accelerate(nodes,parent,marking,deadline) {
  const witnesses = []
  let changed
  do {
    changed = false
    for (let id=parent; id>=0; id=nodes[id].parent) {
      if ((id & 63) === 0 && Date.now() >= deadline) return null
      const ancestor = nodes[id].marking
      if (!atLeast(marking,ancestor)) continue
      const places = []
      for (let p=0; p<marking.length; p++) {
        if (marking[p] !== omega && marking[p] > ancestor[p]) {
          marking[p] = omega
          places.push(p)
          changed = true
        }
      }
      if (places.length) witnesses.push({ancestor:id,places})
    }
  } while (changed)
  let duplicateOf = null
  for (let id=parent; id>=0; id=nodes[id].parent) {
    if (equal(nodes[id].marking,marking)) { duplicateOf = id; break }
  }
  return {witnesses, duplicateOf}
}

export function coverability(net,{treeLimit=2048,deadline=Infinity}={}) {
  positive(treeLimit)
  if (net.inhibited) return {nodes:[],complete:false,reason:'inhibitors',unbounded:null,witness:null}
  const nodes = [{marking:net.initial.slice(),parent:-1,via:-1,witnesses:[],duplicateOf:null}]
  let reason = null, witness = null
  search: for (let parent=0; parent<nodes.length; parent++) {
    if (Date.now() >= deadline) { reason = 'time'; break }
    const node = nodes[parent]
    if (node.duplicateOf !== null) continue
    for (let via=0; via<net.transitions.length; via++) {
      if (!enabledAt(net,node.marking,via)) continue
      if (nodes.length >= treeLimit) { reason = 'tree'; break search }
      const marking = advance(net,node.marking,via)
      const info = accelerate(nodes,parent,marking,deadline)
      if (!info) { reason = 'time'; break search }
      const id = nodes.length
      nodes.push({marking,parent,via,...info})
      if (!witness && info.witnesses.length) {
        const a = info.witnesses[0].ancestor
        const prefix = traceTo(net,nodes,a), trace = traceTo(net,nodes,id)
        witness = {id,ancestor:a,places:info.witnesses[0].places,prefix,cycle:trace.slice(prefix.length)}
      }
    }
  }
  return {nodes,complete:!reason,reason,unbounded:witness ? true : reason ? null : false,witness}
}

export function audit(net,options={}) {
  const basis = invariants(net,options.deadline)
  const tree = coverability(net,{...options,deadline:options.treeDeadline ?? options.deadline})
  const graph = reachability(net,options)
  const simulation = replay(net)
  const markings = graph.nodes.map(v => v.marking)
  if (!graph.complete) {
    // A finite tree path or a replay may go beyond the concrete BFS limit.
    for (const node of tree.nodes) if (!node.marking.includes(omega)) markings.push(node.marking)
    for (const m of simulation.markings) markings.push(m)
  }
  verifyConservation(basis,markings)
  if (graph.complete && tree.unbounded) throw Error('Boundedness checks disagree')
  const bounded = graph.complete ? true : tree.unbounded === null ? null : !tree.unbounded
  const maxima = net.places.map(() => 0n)
  for (const marking of markings) {
    marking.forEach((x,i) => { if (x > maxima[i]) maxima[i] = x })
  }
  const max = maxima.reduce((a,b) => a > b ? a : b)
  const k = bounded ? max : null
  const safe = bounded ? k <= 1n : bounded === false || max > 1n ? false : null
  return {graph,tree,basis,bounded,safe,k,bounds:bounded ? maxima : null,simulation}
}
