# Chessence

Šachová aplikace pro rozvoj zahájení, střední hry a koncovek. Funguje na PC i v mobilu.

Zatím umí:

- načíst veřejné partie hráče z Chess.com podle přezdívky,
- určit zahájení a kód ECO,
- rozebrat partii Stockfishem přímo v prohlížeči,
- vysvětlit chyby a ukázat rozhodující tah.

## Spuštění

Je potřeba Node.js 22.18 nebo novější.

```sh
npm install
cp .env.example .env   # doplň CHESSCOM_CONTACT
npm run server         # API na http://localhost:8787
npm run dev            # aplikace, v druhém terminálu
```

`npm run build` připraví produkční verzi do `dist`, kterou pak podává `npm run server`.
Testy spustíš příkazem `npm test`.

## Zdroje a licence

- [Stockfish.js](https://github.com/nmrugg/stockfish.js), GPL-3.0. Kopíruje se z npm balíčku při sestavení.
- [Názvy zahájení Lichess](https://github.com/lichess-org/chess-openings), CC0. Obnoví je `npm run openings`.
- [Veřejné API Chess.com](https://www.chess.com/news/view/published-data-api). Chessence není spojená s Chess.com.
