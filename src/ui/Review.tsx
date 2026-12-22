import { Chess } from 'chess.js'
import { useEffect, useMemo, useRef, useState } from 'react'
import { buildReport, type Eval, type Grade } from '../lib/analysis.ts'
import { Engine, terminalEval } from '../lib/engine.ts'
import { czSan, findOpening, movesOf, numbered, type Game } from '../lib/game.ts'
import { loadEvals, saveEvals } from '../lib/store.ts'
import { Board } from './Board.tsx'

const DEPTH = 14
const LABEL: Record<Grade, string> = { book: 'Teorie', best: 'Nejlepší tah', good: 'Dobrý tah', inaccuracy: 'Nepřesnost', mistake: 'Chyba', blunder: 'Hrubá chyba' }
const MARK: Partial<Record<Grade, string>> = { inaccuracy: '?!', mistake: '?', blunder: '??' }
const OUTCOME = { win: 'Výhra', loss: 'Prohra', draw: 'Remíza' }

function evalText(e: Eval, mated: boolean) {
  if (mated) return 'mat'
  if (e.mate !== null) return `mat za ${Math.abs(e.mate)}`
  return `${e.cp > 0 ? '+' : ''}${(e.cp / 100).toFixed(1).replace('.', ',')}`
}

export function Review({ game }: { game: Game }) {
  const moves = useMemo(() => movesOf(game.pgn), [game])
  const opening = useMemo(() => findOpening(moves), [moves])
  const [evals, setEvals] = useState<Eval[]>(() => loadEvals(game.id, DEPTH, moves.length + 1) ?? [])
  const [error, setError] = useState('')
  const [ply, setPly] = useState(0)
  const [showBetter, setShowBetter] = useState(false)
  const list = useRef<HTMLDivElement>(null)
  const total = moves.length + 1
  const ready = evals.length === total

  useEffect(() => {
    if (ready) return
    let stop = false
    const engine = new Engine()
    const run = async () => {
      const fens = [moves[0]?.before, ...moves.map((m) => m.after)].filter((f) => f !== undefined)
      const out: Eval[] = []
      for (const fen of fens) {
        const c = new Chess(fen)
        out.push(c.isCheckmate() ? terminalEval(fen, 'mate') : c.isStalemate() || c.isInsufficientMaterial() ? terminalEval(fen, 'draw') : await engine.evaluate(fen, DEPTH))
        if (stop) return
        setEvals([...out])
      }
      saveEvals(game.id, DEPTH, out)
    }
    run().catch((e: Error) => { if (!stop) setError(e.message) })
    return () => { stop = true; engine.close() }
    // Rozbor běží jednou pro každou partii.
  }, [game.id])

  const report = useMemo(() => (ready ? buildReport(game, moves, evals, opening?.ply ?? 0) : null), [ready, game, moves, evals, opening])
  const go = (n: number) => { setShowBetter(false); setPly(Math.max(0, Math.min(moves.length, n))) }

  useEffect(() => { if (report?.verdict.ply != null) go(report.verdict.ply + 1) }, [report])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(ply - 1)
      else if (e.key === 'ArrowRight') go(ply + 1)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })
  useEffect(() => {
    const el = list.current
    const cur = el?.querySelector<HTMLElement>('[aria-current]')
    if (el && cur) el.scrollTop = cur.offsetTop - el.clientHeight / 2
  }, [ply])

  const move = moves[ply - 1]
  const info = report?.plies[ply - 1]
  const better = showBetter && info && move ? evals[ply - 1]!.line[0]! : null
  const white = report ? report.chances[better ? ply - 1 : ply]! : 50
  const [top, bottom] = game.me === 'w' ? [game.black, game.white] : [game.white, game.black]
  const opp = game.me === 'w' ? 'b' : 'w'
  const buttons: [string, string, number][] = [['Na začátek', 'M6 5v14M18 5l-8 7 8 7', 0], ['Předchozí tah', 'M15 5l-8 7 8 7', ply - 1], ['Další tah', 'M9 5l8 7-8 7', ply + 1], ['Na konec', 'M18 5v14M6 5l8 7-8 7', moves.length]]

  return (
    <div className="wrap page">
      <a className="back" href="#partie">Zpět na partie</a>
      <h1>{opening?.name.split(': ')[0] ?? 'Neznámé zahájení'}</h1>
      <p className="muted">{opening && `${opening.name.split(': ')[1] ? `${opening.name.split(': ')[1]}, ` : ''}${opening.eco}, teorie do ${Math.ceil(opening.ply / 2)}. tahu. `}{OUTCOME[game.outcome]} {new Date(game.endTime).toLocaleDateString('cs-CZ')}. <a href={game.url}>Partie na Chess.com</a></p>
      <div className="review">
        <div>
          <div className="player"><span>{top.name} ({top.rating})</span>{report && <span>{report.accuracy[opp]} %</span>}</div>
          <div className="boardrow">
            <div className={`evalbar ${game.me === 'b' ? 'flip' : ''}`} aria-hidden="true"><b style={{ height: `${white}%` }} /></div>
            <Board fen={better ? move!.before : move?.after ?? moves[0]?.before ?? new Chess().fen()} side={game.me} marks={better || !move ? [] : [move.from, move.to]}
              bad={!better && (info?.grade === 'blunder' || info?.grade === 'mistake') ? move!.to : undefined} arrow={better ? [better.slice(0, 2), better.slice(2, 4)] : undefined} />
          </div>
          <div className="player"><span>{bottom.name} ({bottom.rating})</span>{report && <span>{report.accuracy[game.me]} % přesnost</span>}</div>
          <div className="controls">
            {buttons.map(([label, d, to]) => (
              <button key={label} aria-label={label} disabled={to < 0 || to > moves.length || to === ply} onClick={() => go(to)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></button>
            ))}
          </div>
        </div>
        <div className="side">
          {error ? <p className="note bad" role="alert">{error} Obnov stránku a zkus to znovu.</p> : !report ? (
            <div className="note" role="status">Engine prochází partii, pozice {Math.min(evals.length + 1, total)} z {total}.<progress value={evals.length} max={total} /></div>
          ) : (
            <>
              <section className="move" aria-live="polite">
                {!info ? <><h2>Výchozí postavení</h2><p>Partii projdeš šipkami pod deskou nebo na klávesnici.</p></> : (
                  <>
                    <h2>{numbered(ply - 1, info.san)}{MARK[info.grade]} <small className={info.grade}>{LABEL[info.grade]}</small> <small className="muted">hodnocení {evalText(evals[ply]!, info.san.endsWith('#'))}</small></h2>
                    <p>{better ? `Místo ${czSan(info.san)} se nabízelo: ${info.better.map(czSan).join(' ')}.` : info.text}</p>
                    {info.better.length > 0 && <button className="btn ghost" onClick={() => setShowBetter(!showBetter)}>{better ? 'Zpět k partii' : 'Ukázat lepší tah'}</button>}
                  </>
                )}
              </section>
              <section className="verdict">
                <span>{game.outcome === 'loss' ? 'Důvod prohry' : game.outcome === 'win' ? 'Důvod výhry' : 'Výsledek'}</span>
                <h2>{report.verdict.title}</h2>
                <p>{report.verdict.text}</p>
                {report.verdict.ply !== null && <button className="btn" onClick={() => go(report.verdict.ply! + 1)}>Ukázat rozhodující tah</button>}
              </section>
              <section>
                <h3>Průběh partie</h3>
                <svg className="graph" viewBox={`0 0 ${moves.length} 100`} preserveAspectRatio="none" role="img" aria-label="Šance bílého na výhru v průběhu partie"
                  onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); go(Math.round(((e.clientX - r.left) / r.width) * moves.length)) }}>
                  <path className="area" d={`M0 100${report.chances.map((c, i) => `L${i} ${100 - c}`).join('')}V100Z`} />
                  <path className="half" d={`M0 50H${moves.length}`} vectorEffect="non-scaling-stroke" />
                  <path className="cursor" d={`M${ply} 0V100`} vectorEffect="non-scaling-stroke" />
                </svg>
                <p className="muted">Světlá plocha je šance bílého na výhru.</p>
              </section>
            </>
          )}
          <div className="moves" ref={list}>
            {moves.map((m, i) => (
              <span key={i} className="cell">
                {i % 2 === 0 && <em>{i / 2 + 1}.</em>}
                <button aria-current={ply === i + 1 || undefined} onClick={() => go(i + 1)}>{czSan(m.san)} {report && <b className={report.plies[i]!.grade}>{MARK[report.plies[i]!.grade]}</b>}</button>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
