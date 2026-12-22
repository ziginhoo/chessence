export type FetchLike = (url: string, init: { headers: Record<string, string> }) => Promise<Response>

export class UpstreamError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

const API = 'https://api.chess.com/pub/player/'
const HOUR = 3_600_000

/** Klient veřejného API Chess.com. Dotazy posílá po jednom, souběžné API odmítá. */
export function createChesscom(contact: string, fetcher: FetchLike = fetch, now = Date.now) {
  const cache = new Map<string, { until: number; data: unknown }>()
  let queue: Promise<unknown> = Promise.resolve()

  async function load(url: string, ttl: number) {
    const hit = cache.get(url)
    if (hit && hit.until > now()) return hit.data
    const res = await fetcher(url, { headers: { 'User-Agent': `Chessence/0.1 (${contact})`, Accept: 'application/json' } })
    if (res.status === 404) throw new UpstreamError(404, 'Hráč na Chess.com neexistuje.')
    if (res.status === 429) throw new UpstreamError(503, 'Chess.com teď odmítá další dotazy. Zkus to za chvíli.')
    if (!res.ok) throw new UpstreamError(502, `Chess.com odpověděl chybou ${res.status}.`)
    const data: unknown = await res.json()
    if (cache.size >= 500) cache.delete(cache.keys().next().value!)
    cache.set(url, { until: now() + ttl, data })
    return data
  }

  function get(url: string, ttl: number) {
    const job = queue.then(() => load(url, ttl))
    queue = job.catch(() => undefined)
    return job
  }

  return {
    async archives(user: string): Promise<string[]> {
      const data = (await get(`${API}${user.toLowerCase()}/games/archives`, HOUR)) as { archives?: string[] }
      return (data.archives ?? []).map((url) => url.split('/').slice(-2).join('/')).reverse()
    },
    async games(user: string, month: string): Promise<unknown[]> {
      const data = (await get(`${API}${user.toLowerCase()}/games/${month}`, HOUR / 4)) as { games?: unknown[] }
      return data.games ?? []
    },
  }
}
