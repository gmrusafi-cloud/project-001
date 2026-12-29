# FOOTBALL EMPIRE

A persistent, text-first football management simulation for the browser: manage a club across the Premier League, La Liga, Bundesliga, Serie A and Ligue 1 snapshot, set tactics and a starting XI, follow seeded match commentary, negotiate transfers, train players, run finances, develop academy talent and chase trophies across multiple seasons.

The game is fully playable offline in a single browser tab. No account or API key is required for core gameplay.

## Run it

```bash
npm install
npm run dev      # development server on http://localhost:5173
npm test         # Vitest unit + integration tests
npm run build    # type-check + production build
```

## How to play

1. **Create a career** — name your manager, pick a mode (Manager, Club President, Head Coach, Sandbox or Challenge), choose one of 22 clubs, set difficulty and simulation options.
2. **Dashboard** — see your next match, league position, board/fan confidence, balance, objectives and recent news.
3. **Squad / Tactics** — inspect player profiles (radar chart, base rating vs current OVR, fitness, form, contract), pick a formation, and select your XI manually by position or auto-select the best XI. Sliders for tempo, pressing, line, width and directness actually feed the match engine.
4. **Matches** — play the next fixture and watch the seeded commentary unfold with pause/resume, 1x/2x/4x speed and skip-to-full-time. Goals, assists, saves, cards and injuries are recorded against real players and update form, morale, fitness and league statistics.
5. **Transfers & Scouting** — bid on players from other clubs. Offers below the asking value are rejected with a counter; accepted deals charge a 3% agent fee, update both club balances, contracts and wages. You can also sell players, renew contracts and loan players out (they return automatically after 12 matchweeks). AI clubs trade with each other every week and always pay the selling club.
6. **Training, Youth, Staff, Facilities** — run training weeks weighted by focus, intensity, facilities and coaching staff; promote academy prospects; generate one academy intake per season; hire staff; upgrade training/youth/stadium facilities.
7. **Finances & Competitions** — every wage bill, prize payment, transfer and upgrade hits the real balance and the transaction ledger. League tables cover all five leagues in the database.
8. **Career** — earn XP for results, signings, development and season completes; level from Amateur Manager to Football Empire Legend and unlock achievements.

Keyboard: `D` Dashboard · `S` Squad · `T` Tactics · `M` Matches · `R` Transfers · `F` Finances · `C` Career · `Space` pause/resume commentary · `Esc` close dialogs. Shortcuts are ignored while typing. On mobile a bottom navigation bar replaces the sidebar.

## Saves

Careers autosave to **IndexedDB** (with a localStorage fallback) and survive refreshes and browser restarts. You can keep multiple named careers, load or delete them from the start screen, and export/import a full career as JSON from Settings (clipboard or file download).

## Data integrity (important)

- The bundled database contains **22 clubs and 396 players** from Europe's top five leagues. Player ratings in the bundle are **Estimated** simulation values derived from a local snapshot — they are **not** official EA SPORTS FC 27 ratings and are never presented as such. Every profile shows its rating status and source.
- A player's **official/estimated base rating is stored separately** from their in-game current OVR, form and development. Training and matches never overwrite the base rating, and development is capped by potential.
- You can import your own vetted ratings via **Settings → Import Player Data** (CSV `name,pos,ovr,age,nat` or a JSON array). Imports are validated, duplicates are skipped, and imported ratings are labelled *Estimated (user-supplied)* unless you can document a verified source — they are never relabelled as official FC 27 data.
- Generated academy players ("newgens") are explicitly fictional.

## Architecture

- `src/data/world.ts` — club/player database, formations, staff pool
- `src/engine/sim.ts` — fixture generation, seeded match engine, league tables, XP/levels
- `src/engine/ai.ts` — AI tactics, AI transfer market, player development, newgen generation
- `src/store.ts` — Zustand game store: career lifecycle, matches, transfers, finances, season rollover, achievements, imports/exports
- `src/persistence.ts` — IndexedDB save layer with localStorage fallback
- `src/App.tsx` — career creation wizard and all management screens
- `src/tests/engine.test.ts` — engine + career-loop automated tests (23 tests)

## Honest scope

Football Empire is a working foundation with a complete management-to-match-to-table-to-next-season loop, but it is **not** yet the full 160-feature specification. See [`FEATURE_REGISTRY.md`](FEATURE_REGISTRY.md) for the accurate status of every system, including what is not started yet (domestic cups, continental competitions, relegation, an official FC 27 dataset, distinct President-mode mechanics, press conferences, cloud saves). Nothing in the registry is marked complete unless it actually works.
