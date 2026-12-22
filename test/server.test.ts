import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, it, vi } from 'vitest'
import { createHandler } from '../server/app.ts'
import { createChesscom, type FetchLike } from '../server/chesscom.ts'

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

it('posílá kontakt, řadí měsíce od nejnovějšího a používá mezipaměť', async () => {
  const fetcher = vi.fn<FetchLike>(async () => json({ archives: ['https://api.chess.com/pub/player/x/games/2026/11', 'https://api.chess.com/pub/player/x/games/2026/12'] }))
  const api = createChesscom('kontakt', fetcher)
  expect(await api.archives('Nick')).toEqual(['2026/12', '2026/11'])
  await api.archives('nick')
  expect(fetcher).toHaveBeenCalledTimes(1)
  expect(fetcher.mock.calls[0]![0]).toContain('/player/nick/')
  expect(fetcher.mock.calls[0]![1].headers['User-Agent']).toContain('kontakt')
})

it('neposílá souběžné dotazy a po chybě pokračuje', async () => {
  let active = 0
  let peak = 0
  const api = createChesscom('k', async (url) => {
    peak = Math.max(peak, ++active)
    await new Promise((r) => setTimeout(r, 5))
    active--
    return url.includes('bad') ? json({}, 404) : json({ games: [] })
  })
  const all = await Promise.allSettled([api.games('bad', '2026/12'), api.games('one', '2026/12'), api.games('two', '2026/12')])
  expect(peak).toBe(1)
  expect(all.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled'])
})

it('vrací srozumitelné chyby a nepustí ven ze složky dist', async () => {
  const api = createChesscom('k', async () => json({}, 404))
  const server = createServer(createHandler(api, '/neexistuje/dist')).listen(0)
  const base = `http://localhost:${(server.address() as AddressInfo).port}`
  const missing = await fetch(`${base}/api/players/nikdo/archives`)
  expect([missing.status, await missing.json()]).toEqual([404, { error: 'Hráč na Chess.com neexistuje.' }])
  expect((await fetch(`${base}/api/players/a%2Fb/archives`)).status).toBe(404)
  expect((await fetch(`${base}/%2e%2e/%2e%2e/etc/passwd`)).status).toBe(404)
  expect((await fetch(base, { method: 'POST' })).status).toBe(405)
  server.close()
})
