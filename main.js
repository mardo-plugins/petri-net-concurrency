import {parseNet, enabled, replay, fire} from './lib/net.js'
import {audit} from './lib/explore.js'
import {netSVG, reachabilitySVG} from './lib/svg.js'
import {readBlock, section, panel, modal, drawing} from './lib/studio.js'

function tuple(xs) { return '('+xs.join(', ')+')' }
function names(xs) { return xs === null ? 'unknown' : xs.join(' · ') || 'none' }
function trace(xs) { return xs.length ? xs.join(' → ') : 'M0' }
function truth(x) { return x === null ? 'unknown' : x ? 'yes' : 'no' }
function table(net,rows) {
  const lines = [['',...net.transitions], ...rows.map((row,p) => [net.places[p], ...row.map(String)])]
  const widths = lines[0].map((_,j) => Math.max(...lines.map(line => line[j].length)))
  return lines.map(line => line.map((cell,j) => cell.padStart(widths[j])).join('  ')).join('\n')
}
function stateView(net,state) {
  const {marking,sequence} = state
  const active = enabled(net,marking)
  return drawing(netSVG(net,marking))+section('Simulation · '+sequence.length+' firings',
    'M0 = '+tuple(net.initial)+'\nTrace  '+trace(sequence)+'\nNow    '+tuple(marking)+'\nEnabled  '+names(active))
}
function showAudit(net,state,drawGraph) {
  const start = Date.now()
  const report = audit(net,{stateLimit:256,edgeLimit:2048,treeLimit:512,treeDeadline:start+9,deadline:start+24})
  const {graph,tree,basis,bounded,k,safe,bounds} = report
  const status = bounded === false ? 'Unbounded  ·  ω' : bounded === null ? 'Bound unknown' : k+'-bounded'
  const caption = graph.nodes.length+' markings  ·  '+graph.edges.length+' firings  ·  '+
    (graph.complete ? 'complete graph' : 'partial graph · '+graph.reason+' limit')
  let body = section('Place order',names(net.places))
  if (drawGraph) {
    if (graph.nodes.length <= 24 && graph.edges.length <= 60) body += drawing(reachabilitySVG(net,graph))
    else body += section('Graph view','Above 24 markings or 60 firings. See the transition list below.')
  } else body += stateView(net,state)
  body += section('Reachable from M0',[
    '1-safe          '+truth(safe),
    'Deadlock-free   '+truth(graph.deadlockFree),
    'Reversible      '+truth(graph.reversible),
    'All live        '+truth(graph.allLive),
    'Live            '+names(graph.live),
    'Never enabled   '+names(graph.dead),
    'Strong components  '+(graph.count ?? 'unknown'),
    'Place bounds    '+(bounds ? tuple(bounds) : '—')
  ].join('\n'))
  if (graph.deadlocks.length) {
    body += section('Deadlocks · shortest traces',graph.deadlocks.map(d =>
      'M'+d.id+'  '+tuple(d.marking)+'\n'+trace(d.trace)).join('\n\n'))
  }
  if (tree.reason === 'inhibitors') {
    body += section('Coverability','Inhibitors can disable transitions as tokens grow. Only concrete exploration is used.')
  } else {
    let proof = tree.nodes.length+' nodes · '+(tree.complete ? 'complete' : 'partial · '+tree.reason+' limit')
    if (tree.witness) {
      const w = tree.witness
      proof += '\nPrefix  '+trace(w.prefix)+'\nPump    '+trace(w.cycle)+'\nω at    '+names(w.places.map(p => net.places[p]))
    }
    body += section('Karp–Miller coverability tree',proof)
  }
  const laws = basis.P.map((y,i) => tuple(y)+' · M = '+basis.constants[i])
  body += section('P-invariants · checked at all '+graph.nodes.length+' explored markings',laws.join('\n') || 'Trivial kernel')
  body += section('T-invariants · '+names(net.transitions),basis.T.map(tuple).join('\n') || 'Trivial kernel')
  body += section('Pre · I',table(net,net.I))+section('Post · O',table(net,net.O))+
    section('Incidence · O − I · rank '+basis.rank,table(net,net.C))
  if (net.inhibited) body += section('Inhibitor thresholds · zero means absent',table(net,net.H))
  if (drawGraph) {
    body += section('Markings',graph.nodes.map((node,i) => 'M'+i+'  '+tuple(node.marking)).join('\n'))
    body += section('Firing edges',graph.edges.map(e => 'M'+e.from+' — '+net.transitions[e.t]+' → M'+e.to).join('\n') || 'None')
    if (tree.nodes.length) body += section('Tree edges',tree.nodes.map((node,i) => {
      const via = i ? node.parent+' — '+net.transitions[node.via]+' → ' : ''
      return via+i+'  '+tuple(node.marking)+(node.duplicateOf === null ? '' : '  ↩ '+node.duplicateOf)
    }).join('\n'))
  }
  const tone = bounded === false || graph.deadlocks.length ? 'error' : graph.complete ? 'success' : 'warning'
  return panel('Petri net  /  verification',status,caption,body,tone)
}

export function onLoad({mardo,doc}) {
  let serial = 0, scene = [], state = null, pending = null
  function show(window,html) { scene = modal('petri-'+(++serial),window,html) }
  function warn(window,e) { show(window,panel('Petri net','Check the block',e.message,'','warning')) }
  function simulate(window) {
    const net = state.net, active = enabled(net,state.marking)
    show(window,panel('Petri net  /  simulation',active.length ? active.length+' enabled' : 'Deadlock',
      'Place order  '+names(net.places),stateView(net,state),active.length ? 'success' : 'error'))
  }
  function target() {
    if (mardo.editorInfo({editor: doc.id})?.capped !== false) return null
    return mardo.editorInfo({editor: doc.id})?.window
  }
  return {
    on:{
      command({command, editor}) {
        if (editor && editor !== doc.id) return
        if (!['petri.audit','petri.step','petri.reset','petri.graph'].includes(command)) return
        scene = []
        pending = null
        const window = target()
        if (!window) return
        try {
          const {source,start} = readBlock(doc,['petri','pnet'],4096)
          if (!state || state.start !== start || state.version !== doc.version || state.source !== source) {
            const net = parseNet(source,16)
            const sequence = net.sequence.slice()
            const {marking} = replay(net)
            state = {net,sequence,marking,source,start,version:doc.version}
          }
          const {net,marking} = state
          if (command === 'petri.reset') {
            state.sequence = []
            state.marking = net.initial.slice()
            simulate(window)
          } else if (command === 'petri.step') {
            const choices = enabled(net,marking).map(t => ({
              title:t, detail:'→ '+tuple(fire(net,marking,t)), data:{transition:t}
            }))
            if (!choices.length) { simulate(window); return }
            pending = 'fire-'+(++serial)
            scene = [{kind:'picker', id:pending, mode:'filter', at:{window}, choices, placeholder:'Fire one enabled transition'}]
          } else show(window,showAudit(net,state,command === 'petri.graph'))
        } catch (e) { warn(window,e) }
      },
      pick({id,data,cancelled,editor}) {
        if (!pending || id !== pending || (editor && editor !== doc.id)) return
        scene = []
        pending = null
        if (cancelled || typeof data?.transition !== 'string') return
        const window = target()
        if (!window || state.version !== doc.version) return
        try {
          if (state.sequence.length >= 1024) throw Error('Trace limit reached. Reset the simulation.')
          state.marking = fire(state.net,state.marking,data.transition)
          state.sequence.push(data.transition)
          simulate(window)
        } catch (e) { warn(window,e) }
      },
      dismiss({id}) {
        if (id === scene[0]?.id) { scene = []; pending = null }
      }
    },
    onRender() { return scene }
  }
}
