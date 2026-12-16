# RELIC — The Lost Heritage

A 2D archaeology adventure on KUB Chain. Dig up fossils and relics in Khon Kaen, Ayutthaya and Bangkok, upgrade your tools, and bring a forgotten museum back to life. You learn a real, cited fact with every first find.

Built with React, TypeScript, Vite, Phaser 3 and ethers v6. The `RelicGame` Solidity contract lives in [contracts/](contracts/).

## About the game

A mysterious letter brings you to an empty museum. Its exhibits are gone, and the curator needs an explorer. You travel to three excavation sites, dig through the ground for finds, complete each city's goals and restore the site. Restore all three and the museum comes back to life, and you earn the title **Guardian of the Lost Heritage**.

Learning is part of play. The first time you find an item such as a fossil fragment, a dinosaur tooth, ancient pottery or an old coin, a short "Did you know?" card appears in English and Thai with a link to its source. Your first visit to each city works the same way. The objects in the game are fictional, but every fact is real and cited ([src/state/facts.ts](src/state/facts.ts)).

| City | Key find goal | Unlocks | Restore reward |
|---|---|---|---|
| Khon Kaen | 3 fossil fragments | From the tutorial letter | Fossil Certificate and the Drill |
| Ayutthaya | 2 pieces of ancient pottery | After restoring Khon Kaen | Heritage Seal |
| Bangkok | 2 crystals | After restoring Ayutthaya | The ending |

Bangkok currently reuses the Ayutthaya artwork as a temporary placeholder, and the game labels it that way.

## How to play

A How to play screen opens on your first visit (reopen it with ❓). The **👉 Next step** box in the top-left corner always tells you what to do next and has a button that takes you there.

1. **Start.** Talk to the curator in the museum, register as an explorer and read the tutorial letter. It gives you 30 coins, a Pickaxe and a Brush, and opens Khon Kaen.
2. **Walk.** Move with WASD or the arrow keys, or tap where you want to go on a phone. At a glowing spot, press E or click it.
3. **Dig.** A dig site opens a 4×4 board. Each tile shows the tool it needs: the Pickaxe for rock, the Drill for deep rock, the Shovel for soil and the Brush for fossil beds. Choose a tool with keys 1–4 and click until the tile breaks. Each tile gives you one find.
4. **Sell and upgrade.** Sell spare finds for coins, then upgrade your tools at the Workshop. Higher tiers (Basic → Reinforced → Golden → Crystal → Relic) need fewer hits and can dig tiles you couldn't before.
5. **Restore.** Each city has four goals, such as digging a number of tiles or finding a special item. Finish three, then press **Restore** in the Quests panel to unlock the next city.
6. **Trade and collect.** Swap finds with another explorer, fill your museum collection and climb the explorer ranks from Bronze.

A full run takes about 10–15 minutes.

| Control | Action |
|---|---|
| WASD / arrow keys / tap | Walk |
| E or click | Interact |
| 1 / 2 / 3 / 4 | Pickaxe / Drill / Shovel / Brush |
| Enter | Advance dialog |
| Esc | Close panels |
| 🔊 button (top bar) | Mute or unmute. Music and effects volume are in Settings |

### Play modes

The game has two clearly labelled modes with separate saves. Progress never mixes between them.

- **Local demo:** Plays in the browser with no wallet. Progress is saved on this device, and trading runs between two local profiles (Explorer A and B).
- **KUB Chain wallet:** Connect MetaMask or KUB Wallet. Registration, the tutorial, excavation, selling, upgrades, restores and trades are real transactions to the `RelicGame` contract. Excavated tiles are sent in batches (press Submit, or it sends automatically at 8 tiles). Rewards appear only after the transaction is confirmed.

## MVP features

| Feature | Status |
|---|---|
| Museum intro, explorer registration, tutorial letter | Done |
| Three city excavation loops (Khon Kaen, Ayutthaya, Bangkok) on a 4×4 board with tool and tier rules | Done |
| Inventory, selling finds for coins | Done |
| Tool upgrades, 4 tools × 5 tiers | Done |
| City goals, progress bars, restore and unlock the next city | Done |
| Ending: Guardian of the Lost Heritage | Done |
| Guide: How to play, Next step box, Quests panel | Done |
| Knowledge cards (EN/TH) with cited sources | Done |
| Save and reload progress (local mode) | Done |
| Two-player trade with escrow: create, accept, cancel | Done (local profiles, and on-chain in `RelicGame`) |
| Collection progress and explorer rank | Done (local scores only; there is no global leaderboard) |
| Mobile controls: tap to walk, compact layout | Done, not yet tested on a real phone |
| `RelicGame` contract on KUB Chain with MetaMask / KUB Wallet login | Deployed (addresses below) |
| Sound: footsteps, digging effects per tool, tile break, find chime, map opening, cozy background music, mute button and volume sliders | Done |
| AI narrative, final Bangkok art | Not built |

### Contract deployments

From [contracts/deployments/](contracts/deployments/):

| Network | Chain ID | RelicGame address | Deployment transaction |
|---|---|---|---|
| KUB Mainnet | 96 | [0x1356fdd37d08f3093f442d84db7e827be5756ae0](https://www.kubscan.com/address/0x1356fdd37d08f3093f442d84db7e827be5756ae0) | [0xcaed7a3b…0670](https://www.kubscan.com/tx/0xcaed7a3b5847370837c9bd75b8b69394e891622269ddce25561503d46c300670) |
| KUB Testnet | 25925 | [0x1e28f78ed55f9450a456af40860fc942a2046ddd](https://testnet.kubscan.com/address/0x1e28f78ed55f9450a456af40860fc942a2046ddd) | [0xa90ee54a…1a08](https://testnet.kubscan.com/tx/0xa90ee54ac6270f0b15b441537046f627d7cebbecdc0789b8ed4712d2d39f1a08) |

The contract's mining randomness comes from the player's address and a nonce, so results can be predicted. It is meant for a game demo and is unsuitable for prizes of real value. See [contracts/DEPLOYMENT.md](contracts/DEPLOYMENT.md) for network settings and deployment steps.

## Run it locally

Requires Node 20.19+ or 22+.

```sh
npm install
npm run dev     # open the URL the terminal prints
npm run build   # production build into dist/
npm test        # unit tests
```

All sounds and the music are original and made by [tools/build_audio.py](tools/build_audio.py) (needs Python with numpy, and ffmpeg). Run `python tools/build_audio.py` to rebuild them into `public/assets/audio/`.

To enable chain mode, copy `.env.example` to `.env.local` and fill in the public `VITE_KUB_*` and `VITE_RELIC_CONTRACT_ADDRESS` values (see [contracts/DEPLOYMENT.md](contracts/DEPLOYMENT.md)). Never put private keys in any `VITE_` variable.

---

# Developer notes

## RELIC developer handoff v2
The sections below are the original team handoff and build log. This was originally a prompt/specification/asset kit. Use Claude Code from VS Code terminal with working Node LTS/npm, Git and Claude authentication on both machines. The previous starter is superseded by this kit for new work; if already coding, copy docs/assets/config deliberately and coordinate protocol changes, do not overwrite your working repository.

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
