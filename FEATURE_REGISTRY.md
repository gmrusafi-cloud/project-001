# Football Empire — Feature Registry

Statuses use the specification scale: **Not started / In development / Implemented / Tested / Verified**.
"Tested" means covered by the Vitest suite in `src/tests/engine.test.ts` (23 tests) in addition to a passing production build. Nothing is marked complete unless it works in the game.

| System | Status | Notes |
|---|---|---|
| Project architecture (React + TS + Vite + Tailwind + Zustand + Recharts) | Tested | Builds cleanly; chunk-size warning only |
| Design system (Dark Premium + Light Professional themes) | Implemented | Theme toggle in Settings; spec palette in `src/index.css` |
| Responsive layout (desktop sidebar / mobile bottom nav) | Implemented | Needs on-device visual QA pass |
| Keyboard shortcuts (D/S/T/M/R/F/C, Esc, Space) | Implemented | Ignored while typing in inputs |
| Career creation wizard (career, mode, club, difficulty, config) | Tested | Store-level creation tested; all six steps functional |
| Game modes: Manager Career | Tested | Full management loop |
| Game modes: Sandbox (custom balance/difficulty/injury/transfer settings) | Implemented | Basic configuration honoured by the engine |
| Game modes: Club President / Head Coach (distinct mechanics) | In development | Mode is selectable and recorded; responsibilities currently share the manager loop |
| Game modes: Challenge Career | In development | Measurable completions implemented for league title, avoiding bottom place, rebuilding a giant, developing five academy players. Continental/youth-only/low-budget conditions not yet |
| Club database (22 clubs, Top-5 league snapshot) | Tested | Full 20-team memberships per league are In development |
| Player database (396 players, positions, ages, nationalities, contracts, wages, values) | Tested | Ratings are Estimated simulation values — see data integrity in README |
| Official EA SPORTS FC 27 ratings dataset | Not started | No vetted FC 27 dataset is bundled; the CSV/JSON import path below is the supported route |
| Rating provenance (status + source on every player) | Tested | Base rating preserved separately from simulation OVR/form |
| Player data import (CSV/JSON, validation, duplicate detection) | Tested | Imported ratings labelled Estimated/user-supplied, never official |
| Player profiles (radar chart, GK attributes, fitness/form/morale, season stats, contract actions) | Implemented | |
| Squad management (search, captain, sell, renew, loan out/in with automatic return) | Implemented | Loan return implemented; covered indirectly by play-next flow |
| Formations + manual/auto starting XI + bench | Tested | Manual per-slot selection in Tactics; injured players excluded |
| Tactical instructions (mentality, tempo, pressing, line, width, directness, counter, possession) | Tested | Feed `teamStrength`; verified by unit test |
| Set-piece takers / corner routines / individual instructions | In development | `setPiece` slider affects strength; dedicated taker/routine UI not yet |
| Match engine (seeded, minute-by-minute events) | Tested | Determinism, event/score consistency, strength relationship batch-tested |
| Match statistics (possession, shots, xG, cards, fouls, saves…) | Tested | Goals/saves/cards derived from events; passes/tackles are modelled aggregates |
| Live commentary playback (pause, 1x/2x/4x, skip to FT) | Implemented | Commentary reveals the simulated match; pause/speed verified in build, not browser-tested |
| In-match substitutions / tactical changes / team talks | In development | Pre-match tactics apply; mid-match intervention not yet |
| Player match ratings, form, morale, fitness, sharpness updates | Tested | Applied to both teams after every match |
| Injuries (frequency setting, weeks out, recovery) | Implemented | |
| League fixtures (double round-robin) + tables (P/W/D/L/GF/GA/GD/Pts) | Tested | Uniqueness and table maths tested |
| Top scorers / assists / clean sheets | Implemented | Derived from recorded match events |
| Season completion, prizes, history, aging, retirements, new season | Tested | Integration test rolls 2025 → 2026 |
| Domestic cups / continental competitions / relegation / promotion | Not started | League-only in this build |
| Training (focus, intensity, facilities + staff influence, potential cap) | Tested | Base rating preservation and cap tested |
| Youth academy (existing teenagers, intake per season, promotion, fictional newgens) | Tested | Newgen generation bounds tested |
| Staff hiring (12-role pool, salaries, duplicate guard) | Implemented | Staff quality boosts training growth |
| Facilities (training/youth/stadium upgrades with real costs) | Implemented | |
| Transfer market (search, bids, counter-offers, agent fees, wages, contracts) | Tested | Low-bid rejection and completed-signing money movement tested |
| Player sales / contract renewals / loans | Implemented | |
| AI club tactics (varied profiles per club) | Implemented | |
| AI transfer market (weekly, paid, never poaches the user silently) | Tested | Money conservation and user-club protection tested |
| Finances (wages, prize money, transfer ledger, budgets, balances) | Tested | Every transaction updates the club balance |
| Sponsorship/commercial income, debt, bankruptcy | In development | Opening balances/budgets modelled; full economic events not yet |
| Board & fan confidence, club objectives | Implemented | Updated by match results |
| Media/inbox (news generated from real events) | Implemented | Match, transfer, training, youth, retirement, season news |
| Press conferences / media questions / job offers / dismissal | Not started | |
| XP, levels (1–100 curve) and manager titles | Tested | |
| Achievements (12, unlocked from real conditions) | Implemented | First-win detection fixed to user results only; wonderkid requires training-based development |
| Statistics screen (charts, comparisons) | Implemented | Charts render from live career state |
| Save system (IndexedDB, multiple careers, autosave, load/delete) | Implemented | localStorage fallback included; IndexedDB path needs a browser QA pass |
| Save export/import (JSON) | Tested | Round-trip + invalid-save rejection tested in store |
| Career persistence across refresh/restart | Implemented | Via IndexedDB/localStorage; browser QA pending |
| Cloud saves / accounts | Not started | Local-only by design (core game works fully offline) |
| Multi-season / multi-decade world evolution | Implemented | Aging, retirement, AI transfers and newgen replenishment keep squads populated |
| Automated tests | Tested | 23 Vitest tests passing; production build passing |

## Known limitations (honest list)

- Only a 22-club snapshot of the Top-5 leagues (not full 20-team divisions), so seasons are shorter than real life.
- No cup or continental competitions yet; no relegation.
- President and Head Coach modes do not yet have fully distinct responsibility models.
- Transfer-window/registration rules, press conferences, manager job offers and sackings, and cloud saves are future phases.
- The bundled ratings are estimates; official FC 27 data must be imported from a legally obtained, verified source.
