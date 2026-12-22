import { Chess, type Move } from 'chess.js'
import openings from '../data/openings.json'

export type Color = 'w' | 'b'
export type Outcome = 'win' | 'loss' | 'draw'
export interface Player { name: string; rating: number; result: string }
export interface Game {
  id: string; url: string; pgn: string; endTime: number; timeControl: string
  me: Color; white: Player; black: Player; outcome: Outcome
}
export interface Opening { eco: string; name: string; ply: number }

const DRAWS = new Set(['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'])

interface RawPlayer { username: string; rating: number; result: string }
interface RawGame { url: string; pgn?: string; rules: string; end_time: number; time_control: string; white: RawPlayer; black: RawPlayer }

/** Převede partie z Chess.com, nejnovější první. Varianty jako Chess960 vynechá. */
export function parseGames(raw: unknown[], user: string): Game[] {
  return (raw as RawGame[])
    .filter((g) => g.rules === 'chess' && g.pgn)
    .map((g): Game => {
      const me: Color = g.white.username.toLowerCase() === user.toLowerCase() ? 'w' : 'b'
      const result = (me === 'w' ? g.white : g.black).result
      const player = (p: RawPlayer): Player => ({ name: p.username, rating: p.rating, result: p.result })
      return {
        id: g.url.split('/').pop()!, url: g.url, pgn: g.pgn!, endTime: g.end_time * 1000, timeControl: g.time_control,
        me, white: player(g.white), black: player(g.black),
        outcome: result === 'win' ? 'win' : DRAWS.has(result) ? 'draw' : 'loss',
      }
    })
    .sort((a, b) => b.endTime - a.endTime)
}

export function movesOf(pgn: string): Move[] {
  const chess = new Chess()
  chess.loadPgn(pgn)
  return chess.history({ verbose: true })
}

/** Nejdelší pozice partie, kterou zná databáze zahájení. Pozná i přehození tahů. */
export function findOpening(moves: Move[]): Opening | null {
  const db = openings as unknown as Record<string, [string, string]>
  for (let i = Math.min(moves.length, 40) - 1; i >= 0; i--) {
    const hit = db[moves[i]!.after.split(' ').slice(0, 3).join(' ')]
    if (hit) return { eco: hit[0], name: hit[1], ply: i + 1 }
  }
  return null
}

const CZ: Record<string, string> = { Q: 'D', R: 'V', B: 'S', N: 'J' }
export const czSan = (san: string) => san.replace(/[QRBN]/g, (c) => CZ[c]!)
export const numbered = (ply: number, san: string) => `${Math.floor(ply / 2) + 1}${ply % 2 ? '...' : '.'} ${czSan(san)}`
