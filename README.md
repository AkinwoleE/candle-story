# Candle Story

A one-page story of a crypto move, for creators and analysts.

Search a token by name, symbol, or Solana mint, pick a window (24h, 7d, 30d, or custom), and Candle Story builds the desk: the headline numbers, an interactive chart with the turns marked, the largest net sellers on Solana, headlines from around the same time, and whether the baskets moved with it. Every section copies as text or downloads as a 1080×1080 or 1200×675 card. The chart also exports as a short 16:9 or 9:16 video. One click zips the lot.

The marketing page is `/`. The desk is `/app`.

The home page is a landing screen: a pill nav, an **Analytics Dashboard** button, and Spark on a soft lavender field. The dashboard is a grid of about four cards. Hover, focus, or tap a card to open the full section. A sun/moon toggle in both headers switches day and night and remembers the choice.

Spark, the purple gecko, pops in from the edge with a short two-second move, then holds still. He explains the score, the tape, the whale board, the clues ("around the same time, not a cause"), what moved with it, and export. First visit is a Next/Skip tour. `?` calls him back. "Don't show again" is stored in the browser. Reduced motion skips the movement.

Click **Build the story** and the Export card opens with a live, muted preview of the chart drawing through the marked moments and the end card. Desktop and landscape get 16:9. A phone or a narrow portrait window gets 9:16. Replay starts it again. Reduced motion shows a still frame and a play button. Download still offers both shapes, with the one that matches the screen first.

The desk plays like a case file. Headline figures count up. A Dump Score or Pump Score (Ripple, Wave, Swell, Tsunami) and a rank badge summarise how violent the window was. The chart is a tape: play or scrub through the marked turns, and each moment card unlocks as you reach it. A one-shot “guess the sharpest print” sits above the chart. Sellers are a whale board with identicons and size tiers. Headlines are a clue feed. Categories are a versus heat grid plus the overlay chart. A progress strip tracks “Story n/7 uncovered”. Exporting a card or video throws a short burst of confetti. Motion follows `prefers-reduced-motion`. The score is a reading of the tape, not a forecast and not a cause.

Built for the Superteam Long Tail hackathon (CoinGecko + Solana), Analytics, Data & Media track.

**Data by CoinGecko.** That credit is in the app, on every card, and on every video.

## The case file

| Piece | What it does |
| --- | --- |
| Count-up | Close, move, volume multiple, market cap, and distance from ATH animate in. |
| Dump / Pump Score | 0–100 from the size of the move, the volume multiple, the path off the window high, and distance from ATH. Tiers: Ripple, Wave, Swell, Tsunami. Rank S–D. |
| Playable tape | Play and a scrubber step through marked moments. Cards stay locked until the tape or a tap reaches them. |
| Guess the sharpest print | Pick which marked candle moved the most, then the tape shows the answer. |
| Whale board | Ranked sellers, identicon, Minnow / Dolphin / Whale / Leviathan, and the share-point gap to the leader. |
| Clue feed | Headlines from around the same time, opened by hand or as the playhead passes them. |
| Versus board | Heat cells for the token, the benchmark, the categories, and co-movers, above the overlay chart. |
| Story progress | Seven sections, uncovered as you scroll, plus badges for playing the tape and exporting. |
| Confetti | A short burst when a card, video, or zip is saved. Skipped when reduced motion is on. |

## Screenshots

![Landing page, day](docs/screenshots/landing-light.png)

![Landing page, night](docs/screenshots/landing-dark.png)

![Dashboard grid](docs/screenshots/dashboard-grid.png)

![A card opened](docs/screenshots/card-hover.png)

![Spark introducing the tape](docs/screenshots/spark-popup.png)

![Live export preview](docs/screenshots/export-preview.png)

## Screenshots of the earlier desk

Taken in sample mode (`MOCK_DATA` on, or no API key). The default sample is now a fixed Bitcoin week ending 10 Dec 2024 UTC. The shots below are the earlier BONK desk. Neither is a live print.

![The desk, with the BONK headline](docs/screenshots/desk-desktop.png)

![Price and volume, with the turns marked](docs/screenshots/chart.png)

![Clicking a marker focuses that candle](docs/screenshots/chart-moment.png)

![Largest net sellers](docs/screenshots/sellers.png)

![Headlines from around the same time](docs/screenshots/news.png)

![The token against its CoinGecko categories and SOL](docs/screenshots/moved.png)

![The generated thread](docs/screenshots/post.png)

![Mobile](docs/screenshots/mobile.png)

The square card and the video, also from the sample desk:

![1080 square headline card](docs/screenshots/card-headline.png)

![Video, mid-draw, 16:9](docs/screenshots/video-frame.png)

![Video end card](docs/screenshots/video-end.png)

![Stories frame, 9:16](docs/screenshots/video-9x16.png)

The full page is in [docs/screenshots/desk-full.png](docs/screenshots/desk-full.png). A zoomed chart is in [docs/screenshots/chart-zoom.png](docs/screenshots/chart-zoom.png).

## How the CoinGecko API is used

Live mode calls the Pro API at `https://pro-api.coingecko.com/api/v3` with the header `x-cg-pro-api-key`. The key stays on the server. Calls are cached in memory (about 60 seconds for market data, longer for search and the category list), deduped while in flight, and limited to four at a time.

| Endpoint | What it feeds |
| --- | --- |
| `GET /search?query=` | Name and symbol search. A query that is already a CoinGecko id, such as `dogwifcoin`, is also loaded with `GET /coins/{id}`. |
| `GET /coins/{id}` | Name, image, categories, ATH, and the Solana mint from `platforms.solana`. |
| `GET /coins/solana/contract/{mint}` | Search by Solana mint address. |
| `GET /coins/{id}/market_chart` | Price, market cap, and 24h volume for 24h / 7d / 30d, including the prior window used for the volume comparison. `precision=full` so small prices like BONK are not rounded away. |
| `GET /coins/{id}/market_chart/range` | The same series for a custom window, extended backward by one window for the volume comparison. |
| `GET /coins/{id}/ohlc` | Candles for the presets. `interval=hourly` on the Analyst plan, with a fallback to the market-chart closes if OHLC fails. |
| `GET /coins/{id}/ohlc/range` | Candles for a custom window (`hourly` up to 31 days, otherwise `daily`). |
| `GET /coins/categories` | Category market cap and the 24h market-cap change. Names on the coin are matched to these ids. |
| `GET /coins/markets?category=` | The largest coins in each category, with 24h / 7d / 30d changes, for the co-movers and the cap-weighted basket. |
| `GET /news?coin_id=&type=news` | Headlines for that coin. Analyst plan and above. |

The headline is computed from the series, not from the spot ticker: close versus the open of the window, mean 24h volume versus the previous window of the same length, market cap at the close, and distance from the all-time high. CoinGecko's `total_volumes` field is the rolling 24h volume at each timestamp, so the chart labels it that way and does not sum it into a fake interval volume.

Category lines on the overlay are the average of the normalised paths of the largest coins in that category. SOL (or BTC, when the token is SOL) is the benchmark. The write-up compares the token's move with the baskets over the same window. It does not claim a cause.

## How Solana is used

- A mint address in the search box is resolved with CoinGecko's contract endpoint (`/coins/solana/contract/{mint}`).
- If the coin has `platforms.solana`, that mint is sent to Helius. Native SOL uses the wrapped SOL mint.
- Top sellers are sampled around the marked turns, not from the newest page of the whole window. For a busy mint, 100 recent swaps can cover only a few minutes. Candle Story asks Helius `getTransactionsForAddress` for the two hours either side of the largest down candle and the drawdown start (`filters.blockTime`, paged with `paginationToken` until the slice starts), then parses those signatures with the enhanced transactions API. The whale board names the slice. A sell is a swap `tokenInput` of that mint (or, if the parser has no swap event, a net outflow). Shares are of that sampled sell flow. Rows link to Solscan.
- If `HELIUS_API_KEY` is missing, or the token has no Solana mint, that section says so and the rest of the desk still renders.

## News and the post

Headlines come from CoinGecko `/news` and, when `CRYPTOPANIC_API_KEY` is set, CryptoPanic. The client tries `https://cryptopanic.com/api/v1/posts/`, then `/api/free/v2/posts/`, then `/api/growth/v2/posts/`. Set `CRYPTOPANIC_API_BASE` to pin one. The desk keeps headlines inside the window that sit closest to the marked turns, and it keeps the newest ones instead of the oldest eight. If the token itself has nothing in range, it widens the span, then falls back to Solana or meme-category headlines. The copy always says they were published **around the same time**. A missing CryptoPanic key is not reported as the reason the feed is empty.

The X thread is a template filled from those numbers. If `OPENAI_API_KEY` is set, the server asks `gpt-4o-mini` (or `OPENAI_MODEL`) for a JSON thread and keeps it only when every post is short and the credit is present. Otherwise the template is used. The last line is always "Data by CoinGecko."

## Run it

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no keys, the app serves the sample desk and says so. `npm test` checks the moment finder, the sample story, and the video timeline. `npm run build` is the production build.

Sample tokens: **BTC**, **BONK**, **WIF**, **POPCAT**, **SOL**, or a Solana mint (`DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` is BONK). The desk opens on Bitcoin.

## Environment variables

Set these on Vercel (or in `.env.local`). All of them are server-only. Do not prefix them with `NEXT_PUBLIC_`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `COINGECKO_API_KEY` | For live prices | CoinGecko Pro key. Sent as `x-cg-pro-api-key`. Analyst plan covers OHLC range and `/news`. |
| `HELIUS_API_KEY` | For live sellers | Helius key. Query param on the enhanced transactions API. |
| `CRYPTOPANIC_API_KEY` | Optional | CryptoPanic `auth_token`. CoinGecko news still runs without it. |
| `CRYPTOPANIC_API_BASE` | Optional | Override the CryptoPanic posts URL. |
| `OPENAI_API_KEY` | Optional | Drafts the thread. Unset uses the template. |
| `OPENAI_MODEL` | Optional | Defaults to `gpt-4o-mini`. |
| `MOCK_DATA` | Optional | `1` forces the sample desk even if a CoinGecko key is present. Unset or `0` uses live data when `COINGECKO_API_KEY` is set, and the sample desk when it is not. |

## What the video does

Save 16:9 (1280×720, for X) or 9:16 (720×1280, for Stories). The browser draws the line across the window, holds on each marked turn with a caption, and ends on a card that says Data by CoinGecko. Recording uses `canvas.captureStream` and `MediaRecorder`, preferring MP4/H.264 and falling back to WebM when the browser cannot encode MP4. Export all zips both videos, both sizes of every card, and `post.txt`.

## License

[MIT](LICENSE).
