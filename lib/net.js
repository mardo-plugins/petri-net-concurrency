export const omega = 'ω'
const identifier = /^[a-zA-Z_]\w*$/
function natural(x) {
  if (!['string','number','bigint'].includes(typeof x) ||
      (typeof x === 'number' && !Number.isSafeInteger(x)) || !/^\d{1,128}$/.test(String(x))) {
    throw Error('Expected a nonnegative integer of up to 128 digits')
  }
  return BigInt(x)
}

// All matrices are places × transitions. A zero inhibitor entry means absent.
export function makeNet(places, transitions, initial, arcs) {
  const ids = places.concat(transitions)
  if (!places.length || new Set(ids).size !== ids.length || !ids.every(x => typeof x === 'string' && identifier.test(x))) {
    throw Error('Declare places and use distinct place and transition names')
  }
  if (initial.length !== places.length) throw Error('Wrong initial marking size')
  if (places.length > 256 || transitions.length > 256) throw Error('Matrix dimensions exceed 256')
  const ps = new Map(places.map((p,i) => [p,i])), ts = new Map(transitions.map((t,i) => [t,i]))
  const zero = () => places.map(() => transitions.map(() => 0n))
  const I = zero(), O = zero(), H = zero()
  let inhibited = false
  for (const {from,to,weight=1,inhibitor=false} of arcs) {
    const w = natural(weight)
    if (!w) throw Error('Arc weights must be positive')
    if (ps.has(from) && ts.has(to)) {
      const p = ps.get(from), t = ts.get(to)
      if (inhibitor) {
        inhibited = true
        H[p][t] = H[p][t] && H[p][t] < w ? H[p][t] : w
      } else I[p][t] += w
    } else if (!inhibitor && ts.has(from) && ps.has(to)) O[ps.get(to)][ts.get(from)] += w
    else throw Error('Invalid arc '+from+' → '+to+'. Check names, direction and node types.')
  }
  const C = O.map((row,p) => row.map((w,t) => w - I[p][t]))
  return {places:places.slice(), transitions:transitions.slice(), initial:Array.from(initial,natural),
    I, O, C, H, inhibited, sequence:[]}
}

function fields(s) { return s.trim() ? s.trim().split(/[,\s]+/) : [] }
export function parseNet(source, dimensionLimit = 256) {
  const places = [], transitions = [], initial = [], arcs = [], sequence = []
  const overrides = new Map()
  const lines = source.split(/\r\n?|\n/)
  for (let i=0; i<lines.length; i++) {
    const line = lines[i].split('#',1)[0].trim()
    if (!line) continue
    try {
      const directive = /^(places?|P|transitions?|T|M0|fire|trace)(?:\s+|:)/i.exec(line)
      // P and T are also legal node names in arc statements.
      if (directive && !/->|→|-\||-o/i.test(line)) {
        const key = directive[1].toLowerCase()
        const body = line.slice(directive[0].length).trim().replace(/^:/,'').trim()
        if (key === 'fire' || key === 'trace') { sequence.push(...fields(body)); continue }
        if (!body) throw Error('Empty declaration')
        if (key.startsWith('t')) { transitions.push(...fields(body)); continue }
        const items = fields(body.split(/[:=]/).map(part => part.trim()).join('='))
        if (items.length === 2 && identifier.test(items[0]) && /^\d+$/.test(items[1])) {
          items[0] += '='+items.pop()
        }
        for (const item of items) {
          const part = /^([a-zA-Z_]\w*)(?:=(\d+)|\((\d+)\))?$/.exec(item)
          if (!part) throw Error('Invalid place declaration '+item)
          const name = part[1], tokens = natural(part[2] || part[3] || 0)
          if (key === 'm0') {
            if (!part[2] && !part[3]) throw Error('M0 needs a token count')
            if (overrides.has(name)) throw Error('Repeated initial count for '+name)
            overrides.set(name,tokens)
          } else { places.push(name); initial.push(tokens) }
        }
        continue
      }
      const mark = /^M_?0\((\w+)\)\s*=\s*(\d+)$/i.exec(line)
      if (mark) {
        if (overrides.has(mark[1])) throw Error('Repeated initial count for '+mark[1])
        overrides.set(mark[1],natural(mark[2]))
        continue
      }
      const wrapped = line.startsWith('(') && line.endsWith(')') ? line.slice(1,-1).trim() : line
      const arc = /^(?:(inhibit|inhibitor|arc)\s+)?([a-zA-Z_]\w*)\s*(->|→|-\||-o)\s*([a-zA-Z_]\w*)(?:\s*:\s*(\d+))?$/i.exec(wrapped)
      if (!arc) throw Error('Expected a declaration or weighted arc')
      const inhibitor = /^inhibit/i.test(arc[1] || '') || !['->','→'].includes(arc[3])
      arcs.push({from:arc[2], to:arc[4], weight:arc[5] || '1', inhibitor})
    } catch (e) { throw Error('Line '+(i+1)+' · '+e.message) }
  }
  if (places.length > dimensionLimit || transitions.length > dimensionLimit) {
    throw Error('Use at most '+dimensionLimit+' places and transitions per block')
  }
  for (const [name,count] of overrides) {
    const p = places.indexOf(name)
    if (p < 0) throw Error('Unknown place '+name)
    initial[p] = count
  }
  const net = makeNet(places,transitions,initial,arcs)
  net.sequence = sequence
  for (const name of sequence) transitionIndex(net,name)
  return net
}

function transitionIndex(net,t) {
  const index = typeof t === 'string' ? net.transitions.indexOf(t) : t
  if (!Number.isInteger(index) || index < 0 || index >= net.transitions.length) throw Error('Unknown transition '+t)
  return index
}

// Used by both concrete exploration and the monotone ω-extension.
export function enabledAt(net,marking,t) {
  for (let p=0; p<marking.length; p++) {
    const m = marking[p], h = net.H[p][t]
    if (m === omega ? h !== 0n : (m < net.I[p][t] || (h !== 0n && m >= h))) return false
  }
  return true
}
export function advance(net,marking,t) {
  return marking.map((x,p) => x === omega ? omega : x + net.C[p][t])
}
function checkMarking(net,marking,allowOmega) {
  if (Array.isArray(marking) && marking.length === net.places.length) {
    for (const x of marking) {
      if ((allowOmega && x === omega) || (typeof x === 'bigint' && x >= 0n)) continue
      throw Error('Invalid marking. Expected nonnegative BigInt tokens')
    }
    return
  }
  throw Error('Invalid marking. Expected one entry per place')
}
export function enabled(net,marking=net.initial) {
  checkMarking(net,marking,true)
  return net.transitions.filter((_,t) => enabledAt(net,marking,t))
}
export function fire(net,marking,transition) {
  const t = transitionIndex(net,transition)
  checkMarking(net,marking,false)
  if (!enabledAt(net,marking,t)) throw Error('Disabled transition '+net.transitions[t])
  return advance(net,marking,t)
}
export function replay(net,sequence=net.sequence) {
  let marking = net.initial.slice()
  const markings = [marking]
  for (let i=0; i<sequence.length; i++) {
    try { marking = fire(net,marking,sequence[i]) }
    catch (e) { throw Error('Firing '+(i+1)+' · '+e.message) }
    markings.push(marking)
  }
  return {marking, markings}
}
