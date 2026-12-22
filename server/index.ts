import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createHandler } from './app.ts'
import { createChesscom } from './chesscom.ts'

if (existsSync('.env')) process.loadEnvFile('.env')
const contact = process.env.CHESSCOM_CONTACT
if (!contact) {
  console.error('Chybí CHESSCOM_CONTACT (e-mail nebo přezdívka na Chess.com). Viz .env.example.')
  process.exit(1)
}
const port = Number(process.env.PORT ?? 8787)
const dist = fileURLToPath(new URL('../dist', import.meta.url))
createServer(createHandler(createChesscom(contact), dist)).listen(port, () => console.log(`http://localhost:${port}`))
