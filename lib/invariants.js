// Each rational is reduced and has a positive denominator.
function abs(x) { return x < 0n ? -x : x }
function gcd(a,b) {
  a = abs(a); b = abs(b)
  while (b) { const r = a % b; a = b; b = r }
  return a
}
const zero = {n:0n, d:1n}
function fraction(n,d=1n) {
  if (!d) throw Error('Zero denominator')
  if (!n) return zero
  const g = gcd(n,d) * (d < 0n ? -1n : 1n)
  return {n:n/g,d:d/g}
}
function subtractProduct(a,b,c) {
  if (!b.n || !c.n) return a
  return fraction(a.n*b.d*c.d - b.n*c.n*a.d, a.d*b.d*c.d)
}

export function dot(a,b) {
  if (a.length !== b.length) throw Error('Vector length mismatch')
  let sum = 0n
  for (let i=0; i<a.length; i++) sum += a[i]*b[i]
  return sum
}

export function rref(matrix,width=matrix[0]?.length || 0,deadline=Infinity) {
  const rows = matrix.map(row => {
    if (row.length !== width) throw Error('Ragged matrix')
    return row.map(x => fraction(x))
  })
  const pivots = []
  for (let j=0; j<width && pivots.length<rows.length; j++) {
    const r = pivots.length
    let next = r
    while (next < rows.length && !rows[next][j].n) next++
    if (next === rows.length) continue
    const pivot = rows[next]
    rows[next] = rows[r]
    rows[r] = pivot
    const divisor = pivot[j]
    for (let k=j; k<width; k++) {
      const f = pivot[k]
      pivot[k] = fraction(f.n * divisor.d, f.d * divisor.n)
    }
    for (let i=0; i<rows.length; i++) {
      if (Date.now() >= deadline) throw Error('Matrix time limit reached')
      if (i === r || !rows[i][j].n) continue
      const scale = rows[i][j]
      for (let k=j; k<width; k++) rows[i][k] = subtractProduct(rows[i][k],scale,pivot[k])
    }
    pivots.push(j)
  }
  return {rows,pivots}
}

// One rational kernel vector per free column, then clear denominators and
// divide by the common gcd. Sign is canonical, mixed signs are meaningful.
export function kernel(matrix,width=matrix[0]?.length || 0,deadline=Infinity) {
  const {rows,pivots} = rref(matrix,width,deadline)
  const basis = []
  for (let j=0; j<width; j++) {
    if (pivots.includes(j)) continue
    let scale = 1n
    for (let i=0; i<pivots.length; i++) {
      const d = rows[i][j].d
      scale = scale / gcd(scale,d) * d
    }
    const x = Array(width).fill(0n)
    x[j] = scale
    pivots.forEach((p,i) => { x[p] = -rows[i][j].n * (scale / rows[i][j].d) })
    const g = x.reduce(gcd,0n) * (x.find(a => a !== 0n) < 0n ? -1n : 1n)
    const primitive = x.map(a => a/g)
    if (matrix.some(row => dot(row,primitive) !== 0n)) throw Error('Kernel verification failed')
    basis.push(primitive)
  }
  return basis
}

export function invariants(net,deadline=Infinity) {
  const columns = net.transitions.map((_,t) => net.C.map(row => row[t]))
  const P = kernel(columns,net.places.length,deadline)
  const T = kernel(net.C,net.transitions.length,deadline)
  const constants = P.map(y => dot(y,net.initial))
  if (net.places.length-P.length !== net.transitions.length-T.length) throw Error('Kernel dimensions disagree')
  return {P,T,constants,rank:net.places.length-P.length}
}

export function verifyConservation(basis,markings) {
  for (const m of markings) {
    for (let i=0; i<basis.P.length; i++) {
      if (dot(basis.P[i],m) !== basis.constants[i]) throw Error('Token conservation failed')
    }
  }
  return true
}
