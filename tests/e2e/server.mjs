import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { gzipSync } from 'node:zlib'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webm': 'video/webm', '.mp4': 'video/mp4' }

/** Liest das `_headers`-Format von Netlify und Cloudflare. */
function parseHeaders(text) {
  const rules = []
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) rules.push({ path: line.trim(), headers: [] })
    else if (line.trim()) { const [, k, v] = /^\s*([^:]+):\s*(.*)$/.exec(line); rules.at(-1).headers.push([k, v]) }
  }
  return (url) => Object.fromEntries(rules.filter((r) => (r.path.endsWith('*') ? url.startsWith(r.path.slice(0, -1)) : url === r.path)).flatMap((r) => r.headers))
}

/** Wie das echte Hosting: statische Dateien, unbekannte Adressen liefern index.html, Kopfzeilen aus `_headers`. */
export function serve(dist, port, backend) {
  const headersFor = parseHeaders(readFileSync(join(dist, '_headers'), 'utf8'))
  const extra = `${backend} ${backend.replace('http', 'ws')}`
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
    let file = join(dist, path)
    if (path === '/_headers' || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
    for (const [k, v] of Object.entries(headersFor(path))) {
      // Einzige Abweichung vom Original: die lokale Supabase-Adresse.
      res.setHeader(k, k === 'Content-Security-Policy' ? v.replace(/(connect-src|media-src) [^;]*/g, (m) => `${m} ${extra}`) : v)
    }
    const type = TYPES[extname(file)] ?? 'application/octet-stream', { size } = statSync(file)
    res.setHeader('Content-Type', type)
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
    if (range) {
      const from = +range[1], to = range[2] ? Math.min(+range[2], size - 1) : size - 1
      res.writeHead(206, { 'Content-Range': `bytes ${from}-${to}/${size}`, 'Content-Length': to - from + 1, 'Accept-Ranges': 'bytes' })
      createReadStream(file, { start: from, end: to }).on('error', () => res.destroy()).pipe(res)
    } else if (/text|javascript|svg/.test(type)) {
      res.writeHead(200, { 'Content-Encoding': 'gzip' }).end(gzipSync(readFileSync(file)))
    } else {
      res.writeHead(200, { 'Content-Length': size, 'Accept-Ranges': 'bytes' })
      createReadStream(file).on('error', () => res.destroy()).pipe(res)
    }
  })
  return new Promise((resolve, reject) => { server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server)) })
}
