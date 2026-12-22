import type { Color } from '../lib/game.ts'

// Vlastní figurky Chessence.
const BASE = <path d="M10 32h20l1.5 4.5h-23Z" />
const PIECES: Record<string, React.ReactNode> = {
  p: <><path d="M14.5 32C14.5 25 17.500 23 17.500 18h5c0 5 3 7 3 14Z" /><circle cx="20" cy="13.5" r="5.5" /></>,
  r: <path d="M12.500 32V19L10 16V7h5v3.5h2.700V7h4.600v3.500H25V7h5v9l-2.500 3v13Z" />,
  b: <><path d="M14.500 32l2-6h7l2 6Z" /><path d="M20 8C27 14 28.500 21 25 26H15C11.500 21 13 14 20 8Z" /><path d="M21 13l-3.500 6" fill="none" /><circle cx="20" cy="6" r="2.3" /></>,
  n: <><path d="M12.500 32C12.500 25 19 22.500 18.500 18.500 16 18.500 14.500 21.500 12 21 9 20.300 8.800 17.300 10.800 15L16.500 9 17.500 4.500 21.500 7.800C29 10 31 19 28.500 32Z" /><circle cx="18" cy="12.5" r=".9" /></>,
  q: <><path d="M12.500 32L8 13l6.500 7L16 9.500l4 9.500 4-9.500 1.500 10.500 6.500-7-4.500 19Z" /><circle cx="8" cy="11" r="2" /><circle cx="16" cy="7.5" r="2" /><circle cx="24" cy="7.5" r="2" /><circle cx="32" cy="11" r="2" /></>,
  k: <><path d="M18.700 2h2.600v3.200h3.200v2.600h-3.200V13h-2.600V7.800h-3.200V5.200h3.200Z" /><path d="M13 32C5.500 23 7.500 13.500 14.500 13.500c3 0 5 2 5.500 4 .5-2 2.500-4 5.500-4 7 0 9 9.500 1.500 18.500Z" /></>,
}

function Piece({ code }: { code: string }) {
  const white = code === code.toUpperCase()
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" fill={white ? '#fff' : '#12303a'} stroke={white ? '#12303a' : '#dcebec'} strokeWidth={white ? 1.5 : 1.1} strokeLinejoin="round" strokeLinecap="round">
      {PIECES[code.toLowerCase()]}
      {BASE}
    </svg>
  )
}

function pieces(fen: string) {
  const out: Record<string, string> = {}
  fen.split(' ')[0]!.split('/').forEach((row, y) => {
    let x = 0
    for (const c of row) {
      if (/\d/.test(c)) x += Number(c)
      else out['abcdefgh'[x++]! + (8 - y)] = c
    }
  })
  return out
}

interface Props { fen: string; side: Color; marks?: string[]; bad?: string; arrow?: [string, string] }

export function Board({ fen, side, marks = [], bad, arrow }: Props) {
  const files = side === 'w' ? 'abcdefgh' : 'hgfedcba'
  const ranks = side === 'w' ? '87654321' : '12345678'
  const on = pieces(fen)
  const at = (sq: string) => [files.indexOf(sq[0]!) * 10 + 5, ranks.indexOf(sq[1]!) * 10 + 5] as const
  let shape: React.ReactNode = null
  if (arrow) {
    const [x, y] = at(arrow[0])
    const [X, Y] = at(arrow[1])
    const len = Math.hypot(X - x, Y - y)
    const u = (X - x) / len
    const v = (Y - y) / len
    const [a, b] = [X - u * 4.5, Y - v * 4.5]
    shape = (
      <svg className="arrow" viewBox="0 0 80 80" aria-hidden="true">
        <path d={`M${x + u * 2} ${y + v * 2}L${a} ${b}`} stroke="#0b4252" strokeWidth="2" />
        <path d={`M${X - u} ${Y - v}L${a - v * 2.6} ${b + u * 2.6}L${a + v * 2.6} ${b - u * 2.6}Z`} fill="#0b4252" />
      </svg>
    )
  }
  return (
    <div className="board" role="img" aria-label={`Šachovnice, pozice ${fen.split(' ')[0]}`}>
      {[...ranks].flatMap((r) => [...files].map((f) => {
        const sq = f + r
        const dark = ('abcdefgh'.indexOf(f) + Number(r)) % 2 === 1
        return (
          <div key={sq} className={[dark && 'dark', sq === bad ? 'bad' : marks.includes(sq) && 'mark'].filter(Boolean).join(' ')}>
            {on[sq] && <Piece code={on[sq]} />}
            {f === files[0] && <i>{r}</i>}
            {r === ranks[7] && <i className="file">{f}</i>}
          </div>
        )
      }))}
      {shape}
    </div>
  )
}
