import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { buildReport, winChance, type Eval } from '../src/lib/analysis.ts'
import { parseInfo, terminalEval } from '../src/lib/engine.ts'
import { czSan, findOpening, movesOf, numbered, parseGames, type Game } from '../src/lib/game.ts'

const TWO_KNIGHTS = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. Ng5 d5 5. exd5 Na5 6. Bb5+ Bd7 7. Qe2 Bxb5 8. c4 Nxc4'
const game = (over: Partial<Game> = {}): Game => ({
  id: '1', url: 'https://www.chess.com/game/live/1', pgn: TWO_KNIGHTS, endTime: 0, timeControl: '600', me: 'w', outcome: 'loss',
  white: { name: 'a', rating: 1300, result: 'resigned' }, black: { name: 'b', rating: 1300, result: 'win' }, ...over,
})
const even = (n: number): Eval[] => Array.from({ length: n }, () => ({ cp: 0, mate: null, line: [] }))

describe('partie', () => {
  it('určí stranu, výsledek a vynechá varianty', () => {
    const p = (username: string, result: string) => ({ username, rating: 1200, result })
    const raw = (n: number, white: object, black: object, rules = 'chess') => ({ url: `https://www.chess.com/game/live/${n}`, pgn: '1. e4 e5', rules, end_time: n, time_control: '600', white, black })
    const games = parseGames([
      raw(1, p('Nick', 'win'), p('x', 'resigned')), raw(2, p('x', 'win'), p('nick', 'timeout')),
      raw(3, p('nick', 'repetition'), p('x', 'repetition')), raw(4, p('nick', 'win'), p('x', 'resigned'), 'chess960'),
    ], 'nick')
    expect(games.map((g) => [g.id, g.me, g.outcome])).toEqual([['3', 'w', 'draw'], ['2', 'b', 'loss'], ['1', 'w', 'win']])
  })
  it('najde zahájení i po přehození tahů', () => {
    expect(findOpening(movesOf(TWO_KNIGHTS))).toMatchObject({ eco: 'C58', ply: 11 })
    expect(findOpening(movesOf('1. Nf3 d5 2. d4'))?.eco).toBe('D02')
    expect(findOpening([])).toBeNull()
  })
  it('píše tahy česky', () => {
    expect(czSan('Nbxd7+')).toBe('Jbxd7+')
    expect(czSan('e8=Q#')).toBe('e8=D#')
    expect(numbered(15, 'Nxc4')).toBe('8... Jxc4')
  })
})

describe('engine', () => {
  it('převádí hodnocení do pohledu bílého', () => {
    expect(parseInfo('info depth 14 score cp 30 nodes 1 pv e7e5 g1f3', false)).toEqual({ cp: -30, mate: null, line: ['e7e5', 'g1f3'] })
    expect(parseInfo('info depth 14 score mate -2 nodes 1 pv e7e5', false)?.mate).toBe(2)
    expect(parseInfo('info depth 14 score cp 30 lowerbound nodes 1 pv e7e5', true)).toBeNull()
    expect(parseInfo('bestmove e2e4', true)).toBeNull()
  })
  it('mat a pat hodnotí bez enginu', () => {
    const mated = new Chess()
    mated.loadPgn('1. f3 e5 2. g4 Qh4#')
    expect(winChance(terminalEval(mated.fen(), 'mate'))).toBe(0)
    expect(winChance(terminalEval(mated.fen(), 'draw'))).toBe(50)
  })
})

describe('rozbor', () => {
  it('pozná chybějící braní zpět a označí ho za důvod prohry', () => {
    const moves = movesOf(TWO_KNIGHTS)
    const evals = even(moves.length + 1)
    evals[14] = { cp: 244, mate: null, line: ['e2b5', 'c7c6'] }
    evals[15] = { cp: -689, mate: null, line: ['a5c4'] }
    evals[16] = { cp: -650, mate: null, line: [] }
    const r = buildReport(game(), moves, evals, 11)
    expect(r.plies[14]).toMatchObject({ san: 'c4', grade: 'blunder', theme: 'recapture', better: ['Qxb5+', 'c6'] })
    expect(r.verdict).toMatchObject({ ply: 14, title: 'Chybělo braní zpět' })
    expect(r.plies[14]!.text).toContain('8. Dxb5+')
    expect(r.plies[0]!.grade).toBe('book')
  })
  it('pozná přehlédnutý mat', () => {
    const pgn = '1. f3 e5 2. g4 Qh4#'
    const moves = movesOf(pgn)
    const evals = even(5)
    evals[3] = { cp: 0, mate: -1, line: ['d8h4'] }
    evals[4] = { cp: 0, mate: -1, line: [] }
    const r = buildReport(game({ pgn }), moves, evals, 0)
    expect(r.verdict).toMatchObject({ ply: 2, title: 'Přehlédnutý mat' })
    expect(r.plies[2]!.text).toContain('Dh4#')
  })
  it('prohru na čas v dobré pozici nepřipíše tahu', () => {
    const moves = movesOf(TWO_KNIGHTS)
    const g = game({ white: { name: 'a', rating: 1, result: 'timeout' } })
    expect(buildReport(g, moves, even(moves.length + 1), 11).verdict).toMatchObject({ ply: null, title: 'Došel čas' })
  })
  it('odmítne neúplná hodnocení', () => {
    expect(() => buildReport(game(), movesOf(TWO_KNIGHTS), even(3), 0)).toThrow()
  })
})
