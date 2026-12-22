import { useCallback, useEffect, useMemo, useState } from 'react'
import { findOpening, movesOf, parseGames, type Game, type Outcome } from '../lib/game.ts'
import { loadUser, saveUser } from '../lib/store.ts'
import { Review } from './Review.tsx'

async function api<T>(path: string): Promise<T> {
  const res = await fetch(`/api/players/${path}`)
  const body = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(body.error ?? 'Server neodpovídá.')
  return body
}

const RESULT: Record<Outcome, string> = { win: 'Výhra', loss: 'Prohra', draw: 'Remíza' }
const FILTERS: [Outcome | 'all', string][] = [['all', 'Všechny'], ['loss', 'Prohry'], ['win', 'Výhry'], ['draw', 'Remízy']]

function GameRow({ game }: { game: Game }) {
  const opening = useMemo(() => findOpening(movesOf(game.pgn)), [game])
  const opp = game.me === 'w' ? game.black : game.white
  return (
    <a className="game" href={`#partie-${game.id}`}>
      <span className={`result ${game.outcome}`}>{RESULT[game.outcome]}<small>{new Date(game.endTime).toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' })}</small></span>
      <span><strong>{opening?.name ?? 'Neznámé zahájení'}</strong><small>{opening && `${opening.eco}, `}{game.me === 'w' ? 'bílé' : 'černé'} proti {opp.name} ({opp.rating})</small></span>
      <span className="open">Rozbor</span>
    </a>
  )
}

export function App() {
  const [user, setUser] = useState(loadUser)
  const [nick, setNick] = useState(user)
  const [games, setGames] = useState<Game[]>([])
  const [months, setMonths] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<Outcome | 'all'>('all')
  const [hash, setHash] = useState(location.hash)

  useEffect(() => {
    const on = () => { setHash(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])

  const load = useCallback(async (name: string) => {
    setBusy(true); setError(''); setGames([]); setMonths([])
    try {
      const { months } = await api<{ months: string[] }>(`${name}/archives`)
      const first = months[0] ? await api<{ games: unknown[] }>(`${name}/games/${months[0]}`) : { games: [] }
      setGames(parseGames(first.games, name)); setMonths(months.slice(1)); setUser(name); saveUser(name)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }, [])


  const more = async () => {
    setBusy(true); setError('')
    try {
      const { games: raw } = await api<{ games: unknown[] }>(`${user}/games/${months[0]}`)
      setGames((g) => [...g, ...parseGames(raw, user)]); setMonths((m) => m.slice(1))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const id = hash.match(/^#partie-(.+)$/)?.[1]
  const open = games.find((g) => g.id === id)
  const shown = games.filter((g) => filter === 'all' || g.outcome === filter)

  return (
    <>
      <header><div className="wrap"><a className="logo" href="#partie">Chessence</a></div></header>
      <main>
        {open ? <Review key={open.id} game={open} /> : (
          <div className="wrap page">
            <h1>Partie</h1>
            <form onSubmit={(e) => { e.preventDefault(); void load(nick.trim()) }}>
              <label htmlFor="nick">Přezdívka na Chess.com</label>
              <div className="field">
                <input id="nick" value={nick} onChange={(e) => setNick(e.target.value)} required pattern="[A-Za-z0-9_\-]{3,25}" title="3 až 25 znaků: písmena bez diakritiky, číslice, pomlčka, podtržítko" autoComplete="off" spellCheck={false} />
                <button className="btn" disabled={busy}>Načíst partie</button>
              </div>
            </form>
            {error && <p className="note bad" role="alert">{error}</p>}
            {busy && games.length === 0 && <p className="note" role="status">Načítám partie z Chess.com.</p>}
            {!busy && !error && user && games.length === 0 && <p className="note">Hráč {user} tu zatím nemá žádné partie.</p>}
            {games.length > 0 && (
              <>
                <div className="filters" role="group" aria-label="Filtr podle výsledku">
                  {FILTERS.map(([key, label]) => <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>)}
                </div>
                {shown.map((g) => <GameRow key={g.id} game={g} />)}
                {shown.length === 0 && <p className="note">V načtených partiích nic takového není.</p>}
                {months.length > 0 && <button className="btn ghost more" disabled={busy} onClick={() => void more()}>Načíst starší partie</button>}
              </>
            )}
          </div>
        )}
      </main>
      <footer><div className="wrap">Chessence není spojená s Chess.com. Rozbor počítá <a href="https://github.com/nmrugg/stockfish.js">Stockfish.js</a> (<a href="/engine/LICENSE.txt">GPL-3.0</a>), názvy zahájení jsou z databáze Lichess (CC0).</div></footer>
    </>
  )
}
