import type { Eval } from './analysis.ts'

/** Přečte jeden řádek `info` z UCI a převede hodnocení do pohledu bílého. */
export function parseInfo(line: string, whiteToMove: boolean): Eval | null {
  if (!line.startsWith('info ') || /\b(lower|upper)bound\b/.test(line)) return null
  const m = line.match(/ score (cp|mate) (-?\d+).* pv (.+)$/)
  if (!m) return null
  const v = Number(m[2]) * (whiteToMove ? 1 : -1)
  return { cp: m[1] === 'cp' ? v : 0, mate: m[1] === 'mate' ? v : null, line: m[3]!.trim().split(' ') }
}

/** Pozice na konci partie, kde engine nemá co počítat. */
export function terminalEval(fen: string, end: 'mate' | 'draw'): Eval {
  return { cp: 0, mate: end === 'draw' ? null : fen.split(' ')[1] === 'w' ? -1 : 1, line: [] }
}

export class Engine {
  private worker = new Worker('/engine/stockfish.js')
  private fail: ((e: Error) => void) | null = null

  constructor() {
    this.worker.onerror = () => this.fail?.(new Error('Engine se nepodařilo spustit.'))
    this.worker.postMessage('uci')
    this.worker.postMessage('setoption name Hash value 32')
  }

  evaluate(fen: string, depth: number): Promise<Eval> {
    return new Promise((resolve, reject) => {
      this.fail = reject
      let last: Eval | null = null
      this.worker.onmessage = ({ data }: MessageEvent<string>) => {
        last = parseInfo(data, fen.split(' ')[1] === 'w') ?? last
        if (data.startsWith('bestmove')) last ? resolve(last) : reject(new Error('Engine nevrátil hodnocení.'))
      }
      this.worker.postMessage(`position fen ${fen}`)
      this.worker.postMessage(`go depth ${depth}`)
    })
  }

  close() {
    this.worker.terminate()
  }
}
