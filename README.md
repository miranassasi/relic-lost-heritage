# RELIC developer handoff v2
This is a prompt/specification/asset kit, not yet a runnable game. Use Claude Code from VS Code terminal with working Node LTS/npm, Git and Claude authentication on both machines. The previous starter is superseded by this kit for new work; if already coding, copy docs/assets/config deliberately and coordinate protocol changes, do not overwrite your working repository.

## Machine A (Windows PowerShell)
Extract ZIP, open relic-dev-kit in VS Code. Check `node -v`, `npm -v`, `git --version`, `claude --version`. Open Claude Code with `claude`, paste prompt 00_BOOTSTRAP. After working scaffold, create one GitHub repo (private if appropriate). If no Git yet:
```
git init -b main
git add .
git commit -m "Initialize RELIC shared scaffold"
git remote add origin <YOUR_REPO_URL>
git push -u origin main
git switch -c feature/game
```
If existing repo, do not git init again or overwrite remote; integrate files, commit on appropriate branch. Run Claude from root, paste 01_MACHINE_A_GAME. Push `git push -u origin feature/game` after work is committed. `npm run dev` starts Vite after scaffold; use terminal URL. `npm run build` generates dist.

## Machine B (Mac or Windows)
```
git clone <YOUR_REPO_URL>
cd <REPO_FOLDER>
git switch -c feature/blockchain
claude
```
Paste 02_MACHINE_B_BLOCKCHAIN. Own only contracts/ and src/blockchain/. Commit and push `git push -u origin feature/blockchain`. Use separate npm install inside contracts/ per generated instructions. Private .env only inside contracts/, never in prompts or root VITE settings.

## Merge (Machine A only)
Both agents stop editing and commit before merging. Ensure no uncommitted changes. Merge through GitHub PRs or:
```
git switch main
git pull --ff-only origin main
git merge feature/game
git fetch origin
git merge origin/feature/blockchain
```
Resolve conflicts consciously, do not blindly accept all. Run prompt 03_INTEGRATION_RELEASE; npm install, npm run build, npm test; push merged main after successful checks. Vercel import GitHub repo, Vite preset, build npm run build, output dist, public VITE_ env from deployment notes. No secrets. If only one machine, use 04_ONE_MACHINE.

## Schedule relative to start
0–15 scaffold and freeze protocol. 15–90 parallel A gameplay/B contract. 90–120 finish playable local run and integrate adapter or separate trade fallback. 120–150 testnet/two wallets, approved mainnet only if ready. 150–165 build/Vercel/smoke tests. 165–180 pitch and recording. Checkpoint after minute 75: B must choose integrated or separate trade fallback; A cuts fancy movement if core loop incomplete. If less time remains, use fallback immediately. Never sacrifice working KUB proof or playable game for polish.

## Files
CLAUDE.md auto-project instructions; docs/GAME_DESIGN.md prior design; docs/INTEGRATION.md authoritative v2; docs/ASSET_LAYOUT.md map coordinates; src/config/balance.json canonical game data; src/config/assets.json manifest; src/shared/protocol.ts integration boundary; prompts/00–04 exact execution prompts. Five supplied images in public/assets. Bangkok art duplicates Ayutthaya exactly and is temporary. Missing character/item art can be placeholder sprites/emoji. No game or deployed contract is included. Balance not playtested; actual KUB settings must be verified.

## Scaffold baseline (00_BOOTSTRAP, verified)
Stack as installed: React 19.3, Phaser 3.90 (pinned to v3 on purpose; npm `latest` is Phaser 4), ethers 6.17, TypeScript 6.0, Vite 8.4, Vitest 5.1. Requires Node 20.19+ / 22+ (tested on Node 24.18, npm 11.16). `package.json` overrides `ws` to ^8.23.2 to clear a high-severity advisory in ethers' transitive dependency (ws is not in the browser bundle). Do not run `npm audit fix --force`: it downgrades ethers to v5.

| Task | Windows PowerShell | macOS / Linux (zsh/bash) |
|---|---|---|
| Install | `npm install` | `npm install` |
| Dev server | `npm run dev` then open the printed URL | same |
| Production build (outputs `dist/`) | `npm run build` | same |
| Tests (Vitest, once) | `npm test` | same |
| Tests (watch) | `npm run test:watch` | same |
| Typecheck only | `npm run typecheck` | same |
| Preview built site | `npm run preview` | same |
| Clean reinstall | `Remove-Item -Recurse -Force node_modules; npm ci` | `rm -rf node_modules && npm ci` |

TS configs: `tsconfig.app.json` (browser code in `src/`, strict, JSON imports), `tsconfig.test.json` (`*.test.ts`, adds Node types), `tsconfig.node.json` (`vite.config.ts`). `contracts/` is excluded from root TS and has its own npm package (Machine B). The current `src/App.tsx` is a placeholder showing "RELIC" plus the museum map; Machine A replaces it.

## Machine A status (feature/game) — local playable build
**Verified** (unit tests + headless Edge/Playwright run against `npm run dev`, screenshots reviewed):
museum intro + register → one-time tutorial letter (+30 coins, city 1, pickaxe+brush T1) → world map → Khon Kaen excavation board (wrong-tool / tier hints, HP = ceil(hp/tier), one reward per depleted tile) → achievements → shovel T2 upgrade → restore Khon Kaen (certificate, drill T1, Ayutthaya unlocked) → Ayutthaya board → local escrow trade Explorer A → Explorer B → Bangkok restore → ending title "Guardian of the Lost Heritage". Reload keeps progress; no console errors.
Unit tests (`npm test`, 28): every rule in docs/INTEGRATION.md incl. bundles once, pity, XP caps, first-find XP, restore prerequisites, escrow create/accept/cancel/reject, corrupt-save handling, and a seeded bot completing all three cities on 5 seeds.

**Playtest count (seeded bot, no UI time):** 72–109 tiles / 209–297 mining clicks, 4 upgrades, 3 restores per full run → ~10–15 min for a human. No config change needed.

**Not verified / not built:** touch input on a real phone (mobile layout screenshot only); chain mode (waits for Machine B); real art for Bangkok (temporary duplicate of Ayutthaya, labelled in-game); audio; AI narrative.

**Code map:** `src/state/rules.ts` pure rules · `board.ts` 4x4 generator (≥10 mineable tiles) · `localAdapter.ts` GameAdapter (save key `relic.local.v1.*`, profiles A/B) · `store.ts` single store (one pending action, batch ≤8, retry/discard) · `chainLoader.ts` compile-safe hook · `src/game/*` Phaser scenes · `src/components/*` React HUD.

**Chain integration hook (for 03_INTEGRATION_RELEASE):** once `src/blockchain/chainAdapter.ts` exports `createChainAdapter(config): GameAdapter` and `.env.local` sets the public `VITE_KUB_CHAIN_ID`, `VITE_KUB_RPC_URL`, `VITE_KUB_EXPLORER_URL`, `VITE_RELIC_CONTRACT_ADDRESS`, Settings → "KUB Chain wallet" becomes available. No code change in A's files is needed. Mode switch is explicit; local and chain progress never mix. In chain mode tiles batch (Submit button, auto at 8) and rewards appear only after the confirmed receipt.

**90-second demo path:** museum (curator) → garden path dig → letter → map → Khon Kaen board, wrong tool hint, brush fossil bed → Workshop upgrade → Quests: restore → Ayutthaya unlocked → Trade panel (two wallets on chain, or labelled local A/B) → collection / ranking.

**Player guidance:** first-visit How-to-play (EN/TH, reopen with ❓), always-on "👉 Next step" box (`src/state/guide.ts`, unit-tested), first-board explanation, and the Quests panel (next step → story route → current city goals with how-to). Knowledge cards (EN/TH) appear on the first find of fossil fragment, tooth, skull, pottery, golden ornament, ancient coin and on each city's first visit — every card cites its source (`src/state/facts.ts`, checked 2026-12-15); fictional items (relic core, royal artifact, crystal) have no card.

**Controls:** WASD/arrows walk · E or click interact · 1–4 tools (1 Pickaxe, 2 Drill, 3 Shovel, 4 Brush) · Esc closes panels · Enter advances dialog.
