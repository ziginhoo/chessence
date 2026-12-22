import type { Eval } from './analysis.ts'

const KEEP = 60
const read = (key: string) => { try { return localStorage.getItem(key) } catch { return null } }
const write = (key: string, value: string) => { try { localStorage.setItem(key, value) } catch { /* bez úložiště se rozbor jen spočítá znovu */ } }

export const loadUser = () => read('chessence:user') ?? ''
export const saveUser = (user: string) => write('chessence:user', user)

type Saved = { id: string; depth: number; evals: Eval[] }
function all(): Saved[] {
  try { return JSON.parse(read('chessence:evals') ?? '[]') as Saved[] } catch { return [] }
}
export function loadEvals(id: string, depth: number, count: number): Eval[] | null {
  return all().find((s) => s.id === id && s.depth === depth && s.evals.length === count)?.evals ?? null
}
export function saveEvals(id: string, depth: number, evals: Eval[]) {
  const short = evals.map((e) => ({ ...e, line: e.line.slice(0, 6) }))
  write('chessence:evals', JSON.stringify([{ id, depth, evals: short }, ...all().filter((s) => s.id !== id)].slice(0, KEEP)))
}
