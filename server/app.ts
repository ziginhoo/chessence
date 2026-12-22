import { readFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { UpstreamError, type createChesscom } from './chesscom.ts'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
}

export function createHandler(api: ReturnType<typeof createChesscom>, dist: string) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body))
    }
    const path = new URL(req.url ?? '/', 'http://localhost').pathname
    if (req.method !== 'GET') return send(405, { error: 'Povolené je jen čtení.' })

    if (path.startsWith('/api/')) {
      const m = path.match(/^\/api\/players\/([\w-]{3,25})\/(?:archives|games\/(\d{4}\/\d{2}))$/)
      if (!m) return send(404, { error: 'Neplatná přezdívka nebo adresa.' })
      try {
        return send(200, m[2] ? { games: await api.games(m[1]!, m[2]) } : { months: await api.archives(m[1]!) })
      } catch (e) {
        if (e instanceof UpstreamError) return send(e.status, { error: e.message })
        console.error(e)
        return send(502, { error: 'Chess.com se nepodařilo kontaktovat.' })
      }
    }

    const file = normalize(path === '/' ? '/index.html' : path)
    try {
      const body = await readFile(join(dist, file))
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body)
    } catch {
      send(404, { error: 'Nenalezeno.' })
    }
  }
}
