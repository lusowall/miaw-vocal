// Serveur de test : imite une party miaw.tv (page + flux SSE des membres)
// pour tester l'extension sans compte ni vraie party.
//   node test/server.mjs   puis   http://localhost:5178/watch-party/AB3K9X?me=m_luso&hz=300
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname, join, normalize, dirname} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = Number(process.env.PORT || 5178)
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml'}

// Mêmes champs que le vrai flux miaw.tv.
const members = () => [
  {id: 'm_luso', name: 'LusoWall', role: 'host', online: true, guest: false, userId: 'u_luso', avatarVersion: 0, muted: false},
  {id: 'm_sarah', name: 'Sarah', role: 'member', online: true, guest: true, muted: false},
  {id: 'm_yanis', name: 'Yanis', role: 'cohost', online: true, guest: false, userId: 'u_yanis', avatarVersion: 3, muted: false},
  {id: 'm_lea', name: 'Léa', role: 'member', online: true, guest: true, muted: false},
  {id: 'm_ines', name: 'Inès', role: 'member', online: false, guest: true, muted: false}
]

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`)
  const sse = url.pathname.match(/^\/api\/party\/([^/]+)\/events$/)
  if (sse) {
    const code = sse[1].toUpperCase()
    const me = url.searchParams.get('me') || 'm_luso'
    res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive'})
    const snapshot = {id: 'p1', code, settings: {}, items: [], state: {version: 1}, members: members(), messages: [], me: {memberId: me, role: 'member'}, now: Date.now()}
    res.write(`data: ${JSON.stringify({type: 'snapshot', snapshot})}\n\n`)
    const t = setTimeout(() => {
      const list = members().map(m => (m.id === 'm_ines' ? {...m, online: true} : m))
      res.write(`data: ${JSON.stringify({type: 'members', members: list})}\n\n`)
    }, 6000)
    req.on('close', () => clearTimeout(t))
    return
  }

  let path = url.pathname
  if (/^\/watch-party\/[A-Za-z0-9]{6}\/?$/.test(path)) path = '/test/party.html'
  const file = normalize(join(ROOT, path))
  if (!file.startsWith(ROOT)) {
    res.writeHead(403).end()
    return
  }
  try {
    const body = await readFile(file)
    res.writeHead(200, {'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store'})
    res.end(body)
  } catch {
    res.writeHead(404).end('not found')
  }
}).listen(PORT, () => console.log(`test server on http://localhost:${PORT}`))
