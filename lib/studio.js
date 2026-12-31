import {esc} from './art.js'

// Only the caret's fenced block is read. Some API ranges include the delimiters.
export function readBlock(doc, languages, limit) {
  const caret = doc.selection()[0]
  const block = doc.codeBlocks().find(b => typeof b.lang === 'string' && languages.includes(b.lang.toLowerCase()) &&
    b.at[0] <= caret && caret <= b.at[1])
  if (!block) throw Error('Place the caret inside a '+languages.join(' or ')+' fence.')
  if (block.at[1] - block.at[0] > limit) throw Error('Block exceeds '+limit+' UTF-16 units. Use a smaller example.')
  const lines = doc.readText({range:block.at}).split(/\r\n?|\n/)
  const fence = /^(?:\x60{3,}|~{3,})/.exec(lines[0].trim())?.[0]
  while (lines.length && !lines[lines.length-1].trim()) lines.pop()
  // A body-only range can start with negations, even ~~~sat. Tildes need a matching closer.
  const last = lines.length > 1 ? lines[lines.length-1].trim() : ''
  if (fence && last.startsWith(fence) && /^(?:\x60+|~+)$/.test(last)) {
    lines.shift()
    lines.pop()
  } else if (fence?.startsWith('\x60')) lines.shift()
  return {source:lines.join('\n'), start:block.at[0], language:block.lang.toLowerCase()}
}

export function section(title, value) {
  return '<h3>'+esc(title)+'</h3><pre>'+esc(value)+'</pre>'
}

export function drawing(svg) {
  return svg+'<details><summary>SVG 1.1 source</summary><pre class="source">'+esc(svg)+'</pre></details>'
}

// Static, selectable HTML. Scrolling is native with no scroll listeners or JS.
export function panel(title, headline, caption, body, tone='success') {
  return '<style>.studio{box-sizing:border-box;width:min(760px,88vw);max-height:82vh;overflow:auto;'+
    'padding:20px 24px;font:14px/1.55 var(--mardo-font,system-ui);color:var(--mardo-text);user-select:text;-webkit-user-select:text}'+
    '.studio h2{margin:6px 0;font-size:24px;letter-spacing:-.5px;color:var(--mardo-'+tone+')}'+
    '.studio header{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:var(--mardo-muted)}'+
    '.studio h3{margin:16px 0 4px;font-size:14px}.studio pre{font:13px/1.55 var(--mardo-mono,monospace);'+
    'white-space:pre-wrap;overflow-wrap:anywhere;margin:0;padding:10px 12px;background:var(--mardo-panel);'+
    'border:1px solid var(--mardo-border);border-radius:8px}.studio svg{display:block;width:100%;height:auto;margin:16px 0}'+
    '.studio summary{color:var(--mardo-accent);cursor:pointer}.studio .source{max-height:12em;overflow:auto;'+
    'user-select:all;-webkit-user-select:all;font-size:11px}'+
    '.studio footer{color:var(--mardo-muted);margin-top:16px;font-size:12px}</style>'+
    '<article class="studio"><header>'+esc(title)+'</header><h2>'+esc(headline)+'</h2>'+esc(caption)+body+
    '<footer>Read-only snapshot  ·  Escape to close</footer></article>'
}

export function modal(id, window, html) {
  return [{kind:'html', id, at:{window,place:'modal'}, html}]
}
