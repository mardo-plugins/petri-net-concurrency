import {ink,muted,sea,red,esc,short,rect,text,arrow,sheet} from './art.js'
import {enabledAt} from './net.js'

function circle(x,y,r,fill,stroke='none',w=1) {
  return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+w+'"/>'
}
function tokens(x,y,count) {
  if (count === 0n) return ''
  const positions = [[],[[0,0]],[[-10,0],[10,0]],[[0,-11],[-11,9],[11,9]],
    [[-10,-10],[10,-10],[-10,10],[10,10]],[[-13,-13],[13,-13],[0,0],[-13,13],[13,13]]]
  if (count <= 5n) return positions[Number(count)].map(([dx,dy]) => circle(x+dx,y+dy,5.5,ink)).join('')
  const s = String(count)
  return rect(x-30,y-14,60,28,12,ink)+text(x,y+5,short(s,7),s.length > 4 ? 12 : 15,'white',700)
}
function label(x,y,s,color) {
  const w = Math.max(24,s.length*8+12)
  return rect(x-w/2,y-11,w,22,8,'#ffffff',color)+text(x,y+4,s,12,color,700)
}
function point(a,b,p) { return Math.round(a+(b-a)*(3*p*p-2*p*p*p)) }
function port(index,count,span) {
  return count <= 1 ? 0 : Math.round((2*index-count+1)*Math.min(10,span/(count-1)))
}

export function netSVG(net,marking=net.initial) {
  const {places,transitions,I,O,H} = net
  const rows = Math.max(places.length,transitions.length), span = rows*111
  const py = i => Math.round(105+span*(i+0.5)/places.length)
  const ty = i => Math.round(105+span*(i+0.5)/transitions.length)
  let lines = '', labels = '', nodes = ''
  const ps = places.map(() => []), ts = transitions.map(() => [])
  places.forEach((_,p) => transitions.forEach((_,t) => {
    for (const [w,kind] of [[I[p][t],'read'],[H[p][t],'inhibit'],[O[p][t],'write']]) {
      if (!w) continue
      const edge = {p,t,w,kind,pi:ps[p].length,ti:ts[t].length}
      ps[p].push(edge)
      ts[t].push(edge)
    }
  }))
  function connect({p,t,w,kind,pi,ti}) {
    const offset = port(pi,ps[p].length,23)
    const a = py(p)+offset, b = ty(t)+port(ti,ts[t].length,17)
    const color = kind === 'inhibit' ? red : kind === 'read' ? muted : sea
    const start = 174+Math.ceil(Math.sqrt(35*35-offset*offset))
    let d
    if (kind === 'write') {
      d = 'M522 '+b+' C417 '+b+' 312 '+a+' '+start+' '+a
      lines += arrow(d,start,a,180,color,1.9)
    } else {
      d = 'M'+start+' '+a+' C312 '+a+' 417 '+b+' '+(kind === 'inhibit' ? 511 : 522)+' '+b
      if (kind === 'inhibit') {
        lines += '<path d="'+d+'" fill="none" stroke="'+red+'" stroke-width="1.9" stroke-dasharray="5 4"/>'+
          circle(516,b,5,'#fff',red,2)
      } else lines += arrow(d,522,b,0,color,1.9)
    }
    if (w > 1n || kind === 'inhibit') {
      const f = kind === 'read' ? 0.28 : kind === 'write' ? 0.72 : 0.5
      const value = (kind === 'inhibit' ? '<' : '')+short(String(w),9)
      labels += '<g><title>'+esc(w)+'</title>'+label(Math.round(207+315*f),point(a,b,f),value,color)+'</g>'
    }
  }
  places.forEach((p,i) => {
    const y = py(i)
    nodes += '<g><title>'+esc(p+' = '+marking[i])+'</title>'+text(121,y+5,short(p,12),14,ink,600,'end')+
      circle(172,y,35,'#ffffff',ink,2.5)+tokens(172,y,marking[i])+'</g>'
    ps[i].forEach(connect)
  })
  transitions.forEach((t,j) => {
    const y = ty(j), active = enabledAt(net,marking,j)
    nodes += '<g><title>'+esc(t)+'</title>'+rect(524,y-24,160,48,4,active ? '#d6f3e9' : '#e5ebf3',active ? sea : muted,2)+
      rect(530,y-17,5,34,2,active ? sea : muted)+text(607,y+5,short(t,15),15,active ? sea : ink,700)+'</g>'
  })
  return sheet('Petri net  /  '+places.length+' places  ·  '+transitions.length+' transitions',
    'Green bar  enabled      •  tokens      →  weighted flow      ○  inhibitor threshold',
    126+span,lines+labels+nodes)
}

export function reachabilitySVG(net,graph) {
  const {nodes,edges,deadlocks} = graph
  const depths = [], levels = [], pos = []
  nodes.forEach(({parent},i) => {
    const d = parent < 0 ? 0 : depths[parent]+1
    depths.push(d)
    if (!levels[d]) levels[d] = []
    levels[d].push(i)
  })
  const width = Math.max(720,Math.max(...levels.map(ids => ids.length))*194+240)
  levels.forEach((ids,d) => ids.forEach((id,i) => {
    pos[id] = [width/2+194*(i-(ids.length-1)/2),171+d*202]
  }))
  const pairs = new Map()
  for (const e of edges) {
    const key = e.from+','+e.to
    if (!pairs.has(key)) pairs.set(key,{...e,via:[]})
    pairs.get(key).via.push(net.transitions[e.t])
  }
  const dead = new Set(deadlocks.map(d => d.id))
  const occupied = []
  let lines = '', labels = '', boxes = ''
  for (const {from,to,via} of pairs.values()) {
    const [x,y] = pos[from], [u,v] = pos[to]
    const color = dead.has(to) ? red : muted
    const caption = short(via.join(' · '),14)
    const half = Math.max(12,caption.length*4+6)
    let d, cx, cy, endX, endY, angle
    if (from === to) {
      d = 'M'+(x-39)+' '+(y-27)+' c-44 -53 122 -53 78 0'
      endX = x+39; endY = y-27; angle = 130
      cx = x; cy = y-66
    } else if (Math.abs(depths[from]-depths[to]) === 1) {
      // Separate return traffic and stagger labels along each cubic.
      const sign = Math.sign(v-y), dx = Math.sign(u-x)*37
      const lane = pairs.has(to+','+from) ? -sign*(x === u ? 38 : 19) : 0
      const a = x+dx+lane, b = u-dx+lane, top = y+27*sign, bottom = v-27*sign
      const mid = (v+y)/2
      endX = b; endY = bottom; angle = 90*sign
      d = 'M'+a+' '+top+' C'+a+' '+mid+' '+b+' '+mid+' '+b+' '+bottom
      for (const f of [0.34,0.66,0.12,0.88,0.5]) {
        cx = point(a,b,f)
        cy = Math.round(top+(bottom-top)*(1.5*f-1.5*f*f+f*f*f))
        if (!occupied.some(o => Math.abs(o.y-cy)<25 && Math.abs(o.x-cx)<half+o.half+6)) break
      }
    } else if (v < y) {
      const side = x+u >= width ? 1 : -1
      cx = side > 0 ? width-68 : 68
      cy = (v+y)/2
      endX = u+side*60; endY = v+27; angle = -90
      d = 'M'+(x+side*60)+' '+(y-27)+' Q'+(x+side*60)+' '+(y-69)+' '+cx+' '+(y-69)+
        ' V'+(v+69)+' Q'+endX+' '+(v+69)+' '+endX+' '+endY
    } else {
      const sign = x < u ? 1 : -1
      cx = (x+u)/2; cy = y-sign*47
      endX = u-sign*83; endY = v; angle = sign > 0 ? 76 : -104
      d = 'M'+(x+sign*83)+' '+y+' Q'+cx+' '+(y-sign*94)+' '+(u-sign*83)+' '+y
    }
    occupied.push({x:cx,y:cy,half})
    lines += arrow(d,endX,endY,angle,color,1.8)
    labels += '<g><title>'+esc(via.join(', '))+'</title>'+label(cx,cy,caption,color)+'</g>'
  }
  nodes.forEach((node,i) => {
    const [x,y] = pos[i], halt = dead.has(i), color = halt ? red : i === 0 ? sea : ink
    const m = '('+node.marking.join(node.marking.length>6 ? ',' : ', ')+')'
    const name = 'M'+i+(halt ? '   DEADLOCK' : i === 0 ? '   INITIAL' : '')
    boxes += '<g><title>'+esc(name+' '+m)+'</title>'+
      rect(x-82,y-26,164,52,12,halt ? '#ffe7ea' : i === 0 ? '#def6ed' : '#ffffff',color,2)+
      text(x,y-5,name,13,color,700)+text(x,y+15,short(m,20),13,ink)+'</g>'
  })
  return sheet('Reachability  /  '+(graph.complete ? 'complete' : 'partial'),
    nodes.length+' markings   ·   '+edges.length+' firings   ·   '+deadlocks.length+' deadlocks   ·   Tuples in place order',
    47+202*levels.length,lines+labels+boxes,width)
}
