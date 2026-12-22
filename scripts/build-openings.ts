import { writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'

// Zdroj: https://github.com/lichess-org/chess-openings (CC0)
const base = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master/'
const out: Record<string, [string, string]> = {}
for (const letter of 'abcde') {
  const res = await fetch(`${base}${letter}.tsv`)
  if (!res.ok) throw new Error(`${letter}.tsv: HTTP ${res.status}`)
  for (const row of (await res.text()).trim().split('\n').slice(1)) {
    const [eco, name, pgn] = row.split('\t')
    if (!eco || !name || !pgn) throw new Error(`Neplatný řádek: ${row}`)
    const chess = new Chess()
    chess.loadPgn(pgn)
    out[chess.fen().split(' ').slice(0, 3).join(' ')] = [eco, name]
  }
}
writeFileSync(new URL('../src/data/openings.json', import.meta.url), JSON.stringify(out) + '\n')
console.log(`${Object.keys(out).length} pozic`)
