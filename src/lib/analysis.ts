import { Chess, type Move, type PieceSymbol } from 'chess.js'
import { czSan, numbered, type Color, type Game } from './game.ts'

/** Hodnocení pozice z pohledu bílého. `mate` = počet tahů do matu, záporný pro černého. */
export interface Eval { cp: number; mate: number | null; line: string[] }
export type Grade = 'book' | 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
export type Theme = 'recapture' | 'mate' | 'hanging' | 'missedMate' | 'missedWin' | 'other'
export interface Ply { san: string; from: string; to: string; grade: Grade; loss: number; theme: Theme | null; text: string; better: string[] }
export interface Verdict { ply: number | null; title: string; text: string }
export interface Report { plies: Ply[]; chances: number[]; accuracy: { w: number; b: number }; verdict: Verdict }

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
const PIECE: Record<PieceSymbol, string> = { p: 'pěšce', n: 'jezdce', b: 'střelce', r: 'věž', q: 'dámu', k: 'krále' }

/** Šance bílého na výhru v procentech, podle vzorce, který zveřejnil Lichess. */
export function winChance(e: Pick<Eval, 'cp' | 'mate'>): number {
  if (e.mate !== null) return e.mate > 0 ? 100 : 0
  return 100 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, e.cp))))
}

const accuracyOf = (loss: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669))

function play(fen: string, uci: string): Move | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return null
  }
}

export function sanLine(fen: string, line: string[], max = 5): string[] {
  const chess = new Chess(fen)
  const out: string[] = []
  for (const uci of line.slice(0, max)) {
    const m = play(chess.fen(), uci)
    if (!m) break
    chess.move(m.san)
    out.push(m.san)
  }
  return out
}

function material(fen: string, color: Color): number {
  let sum = 0
  for (const row of new Chess(fen).board()) for (const p of row) if (p) sum += p.color === color ? VALUE[p.type] : -VALUE[p.type]
  return sum
}

/** Kolik materiálu hráč ztratí, když soupeř zahraje první tah varianty a braní se dohraje. */
function materialLost(fen: string, line: string[], color: Color): number {
  const chess = new Chess(fen)
  const before = material(fen, color)
  for (const [i, uci] of line.slice(0, 6).entries()) {
    const m = play(chess.fen(), uci)
    if (!m || (i > 0 && !m.captured)) break
    chess.move(m.san)
  }
  return before - material(chess.fen(), color)
}

function explain(moves: Move[], evals: Eval[], i: number): { theme: Theme; text: string } {
  const move = moves[i]!
  const before = evals[i]!
  const after = evals[i + 1]!
  const color = move.color
  const reply = after.line[0] ? play(move.after, after.line[0]) : null
  const best = before.line[0] ? play(move.before, before.line[0]) : null
  const better = best ? ` Lepší bylo ${numbered(i, best.san)}.` : ''
  const mateFor = (e: Eval) => e.mate !== null && (color === 'w' ? e.mate > 0 : e.mate < 0)
  const mateAgainst = (e: Eval) => e.mate !== null && !mateFor(e)

  if (mateAgainst(after) && !mateAgainst(before)) {
    const n = Math.abs(after.mate!)
    const how = moves[i + 1]?.san.endsWith('#') ? `Soupeř hned dal mat tahem ${czSan(moves[i + 1]!.san)}.` : `Soupeř má po odpovědi ${reply ? czSan(reply.san) : ''} vynucený mat${n > 1 ? `, nejdéle ${n}. tahem` : ''}.`
    return { theme: 'mate', text: how + better }
  }
  if (mateFor(before) && !mateFor(after)) {
    return { theme: 'missedMate', text: `V pozici byl vynucený mat.${best ? ` Začínal tahem ${numbered(i, best.san)}.` : ''}` }
  }
  const prev = moves[i - 1]
  if (prev?.captured && VALUE[prev.captured] >= 3 && best?.to === prev.to && move.to !== prev.to) {
    return { theme: 'recapture', text: `Soupeř na ${prev.to} sebral ${PIECE[prev.captured]} a braní zpět nepřišlo.${better}` }
  }
  if (reply?.captured && materialLost(move.after, after.line, color) >= 2) {
    return { theme: 'hanging', text: `Soupeř teď může zahrát ${czSan(reply.san)} a získat ${PIECE[reply.captured]}.${better}` }
  }
  const chance = (e: Eval) => (color === 'w' ? winChance(e) : 100 - winChance(e))
  if (chance(before) >= 70 && chance(after) < 60) {
    return { theme: 'missedWin', text: `Tím zmizela velká část výhody.${better}` }
  }
  return { theme: 'other', text: `${reply ? `Nejsilnější odpověď soupeře je ${czSan(reply.san)}.` : ''}${better}`.trim() }
}

const TITLE: Record<Theme, string> = {
  recapture: 'Chybělo braní zpět', mate: 'Přehlédnutý mat', hanging: 'Ztracený materiál',
  missedMate: 'Nevyužitý mat', missedWin: 'Ztracená výhoda', other: 'Rozhodující chyba',
}

function verdictOf(game: Game, plies: Ply[], chances: number[]): Verdict {
  const side = game.outcome === 'win' ? (game.me === 'w' ? 'b' : 'w') : game.me
  const chance = (k: number) => (side === 'w' ? chances[k]! : 100 - chances[k]!)
  const own = plies.map((p, i) => ({ p, i })).filter(({ i }) => (i % 2 === 0 ? 'w' : 'b') === side)
  const loserResult = (side === 'w' ? game.white : game.black).result

  if (game.outcome === 'loss' && loserResult === 'timeout' && chance(plies.length) >= 40) {
    return { ply: null, title: 'Došel čas', text: 'Pozice na desce prohraná nebyla, rozhodly hodiny.' }
  }
  if (game.outcome === 'draw') {
    return { ply: null, title: 'Remíza', text: 'Partie skončila bez vítěze. Největší výkyvy ukazuje graf.' }
  }
  // Rozhodující je největší chyba, po které se už strana nevrátila do vyrovnané pozice.
  const final = own.filter(({ i, p }) => p.loss >= 10 && chances.slice(i + 1).every((_, d) => chance(i + 1 + d) < 45))
  const pick = (final.length ? final : own.filter(({ p }) => p.loss >= 10)).sort((a, b) => b.p.loss - a.p.loss)[0]
  if (!pick) return { ply: null, title: 'Postupná ztráta pozice', text: 'Nerozhodla jedna velká chyba, výhoda se měnila po malých krocích.' }
  const lead = `${numbered(pick.i, pick.p.san)} snížilo šanci na výhru z ${Math.round(chance(pick.i))} % na ${Math.round(chance(pick.i + 1))} %.`
  return { ply: pick.i, title: game.outcome === 'win' ? `Soupeřova chyba: ${TITLE[pick.p.theme ?? 'other'].toLowerCase()}` : TITLE[pick.p.theme ?? 'other'], text: `${lead} ${pick.p.text}` }
}

/** `evals` má o jednu položku víc než `moves`: výchozí pozice a pozice po každém tahu. */
export function buildReport(game: Game, moves: Move[], evals: Eval[], bookPlies: number): Report {
  if (evals.length !== moves.length + 1) throw new Error('Počet hodnocení neodpovídá počtu tahů.')
  const chances = evals.map(winChance)
  const acc: Record<Color, number[]> = { w: [], b: [] }
  const plies = moves.map((m, i): Ply => {
    const loss = Math.max(0, m.color === 'w' ? chances[i]! - chances[i + 1]! : chances[i + 1]! - chances[i]!)
    acc[m.color].push(accuracyOf(loss))
    const isBest = evals[i]!.line[0] === m.lan
    const grade: Grade = i < bookPlies ? 'book' : isBest ? 'best' : loss >= 20 ? 'blunder' : loss >= 10 ? 'mistake' : loss >= 5 ? 'inaccuracy' : 'good'
    const bad = grade === 'blunder' || grade === 'mistake' || grade === 'inaccuracy'
    const e = bad ? explain(moves, evals, i) : null
    const better = isBest || grade === 'book' ? [] : sanLine(m.before, evals[i]!.line)
    const text = e?.text ?? (grade === 'book' ? 'Tah z databáze zahájení.' : grade === 'best' ? (m.san.endsWith('#') ? 'Mat.' : 'Nejsilnější tah podle enginu.') : `Dobrý tah.${better[0] ? ` Engine dává nepatrně přednost ${czSan(better[0])}.` : ''}`)
    return { san: m.san, from: m.from, to: m.to, grade, loss, theme: e?.theme ?? null, text, better }
  })
  const avg = (a: number[]) => (a.length ? Math.round(a.reduce((s, v) => s + v, 0) / a.length) : 100)
  return { plies, chances, accuracy: { w: avg(acc.w), b: avg(acc.b) }, verdict: verdictOf(game, plies, chances) }
}
