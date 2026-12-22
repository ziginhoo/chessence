import { copyFileSync, mkdirSync } from 'node:fs'

// Engine se do repozitáře neukládá, kopíruje se z balíčku stockfish (GPL-3.0).
const from = new URL('../node_modules/stockfish/', import.meta.url)
const to = new URL('../public/engine/', import.meta.url)
mkdirSync(to, { recursive: true })
for (const ext of ['js', 'wasm']) {
  copyFileSync(new URL(`bin/stockfish-19-lite-single.${ext}`, from), new URL(`stockfish.${ext}`, to))
}
copyFileSync(new URL('Copying.txt', from), new URL('LICENSE.txt', to))
