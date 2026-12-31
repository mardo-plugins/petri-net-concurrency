// A self-contained SVG 1.1 sheet. All text stays selectable in the exported source.
export const ink = '#162d46', muted = '#536980', sea = '#00796b', red = '#ba3547'
export const palette = [sea, '#6451b7', '#b65710', '#216fbc', '#bd3569', '#468323', '#894faa', '#96610e']

export function esc(s) {
  // Match valid pairs first. Some JSC versions stop Unicode regexes at U+FFFF.
  const chars = /[\ud800-\udbff][\udc00-\udfff]|[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]/g
  return String(s).replace(chars,x => x.length === 2 ? x : '�').replace(/&/g,'&amp;')
    .replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
}
export function short(s, n) {
  const chars = Array.from(s)
  return chars.length <= n ? s : chars.slice(0,n-1).join('') + '…'
}
export function text(x,y,s,size=14,color=ink,weight=500,anchor='middle') {
  return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+
    '" text-anchor="'+anchor+'">'+esc(s)+'</text>'
}
export function rect(x,y,w,h,r,fill,stroke='none',width=1) {
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+
    '" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'"/>'
}
// Explicit arrow geometry also survives renderers without SVG marker support.
export function arrow(d,x,y,angle,color=muted,width=1.8) {
  return '<path d="'+d+'" fill="none" stroke="'+color+'" stroke-width="'+width+'"/>'+
    '<path transform="translate('+x+' '+y+') rotate('+angle+')" d="M0 0 L-11 -5 L-8 0 L-11 5 Z" fill="'+color+'"/>'
}
export function sheet(title, subtitle, height, content, width=720) {
  return '<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="'+width+'" height="'+height+
    '" viewBox="0 0 '+width+' '+height+'" font-family="Helvetica Neue, Arial, sans-serif">'+
    '<title>'+esc(title)+'</title><desc>'+esc(subtitle)+'</desc>'+
    rect(1,1,width-2,height-2,18,'#f6f9fc','#d5e0ea')+rect(26,23,5,42,2,sea)+
    text(46,40,title,22,ink,700,'start')+text(46,62,subtitle,14,muted,500,'start')+
    '<path d="M26 82 H'+(width-26)+'" stroke="#d5e0ea"/>'+content+'</svg>'
}
