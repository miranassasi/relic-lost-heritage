# RELIC on KUB Chain

Phase 2 provides RelicGame and a temporary smoke fixture. Deployment and gameplay tests ran on the in-memory Hardhat network only.

## Local development

Run from `contracts/`. This package has its own lockfile. npm scripts use the local Node.js 22.24.0 binary, so the frontend can keep its existing runtime. [Hardhat 3 supports Node.js from 22.13.0](https://hardhat.org/docs/reference/nodejs-support).

```sh
npm ci
npm run compile
npm run export:abi
npm run typecheck
npm test
```

Hardhat 3.25.0 loads the pinned solc-js 0.8.39 from this package. The [KUB deployment guide](https://docs.kubchain.com/quickstart/deploy-smart-contracts-on-kub) specifies Paris bytecode and legacy transactions. We chose optimizer runs of 200. The smoke test uses Hardhat's in-memory Merge network (31337), reads the node's gas price and checks both deployment and storage writes with type 0 transactions. No wallet or environment file is needed.

## KUB L1 network checks

The [KUB network guide](https://docs.kubchain.com/about-kub/connect-to-kub) lists these public defaults. Run `npm run check:rpc` to request only `eth_chainId` from the public networks.

| Hardhat network | Chain ID | RPC | Explorer |
| --- | --- | --- | --- |
| kubTestnet | 25925 (0x6545) | https://rpc-testnet.kubchain.io | https://testnet.kubscan.com |
| kubMainnet | 96 (0x60) | https://rpc.kubchain.io | https://kubscan.com |

On 2026-12-15 the mainnet RPC returned 96. The testnet default failed DNS resolution on Machine B. The read-only check reported that failure and confirmed 25925 through the previous KUB endpoint, `https://rpc-testnet.bitkubchain.io`. Deployment never switches endpoints automatically. If the default still fails, an approved testnet RPC can be set explicitly with `KUB_RPC_URL` and `KUB_CHAIN_ID=25925`.

## Deployment guards

`npm run deploy:testnet` and `npm run deploy:mainnet` target only `contracts/RelicGame.sol:RelicGame` relative to this workspace. Both stop before signing when the game artifact is absent. The script checks the selected chain ID against the RPC before sending. It uses the private environment in this directory as described by `.env.example`. Keep credentials out of Git and all `VITE_*` values.

Test on KUB Testnet with two wallets before requesting team approval for Mainnet. The mainnet script also checks for `RELIC_MAINNET_APPROVED=yes` in the invoking process before loading the local environment file.

## Phase 1 verification

Forced compilation built one Solidity file for Paris. TypeScript checks passed and the local smoke test passed. `npm audit` still flags five development packages through the same [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Hardhat and the plugins require Zod 3. Recheck their supported versions before upgrading to the patched Zod 4 line.

## Phase 2 verification

The build exports the compiled game ABI through `npm run export:abi` into `../src/blockchain/abi.json`. The test suite compares it with the artifact and the v2 signatures. Both deploy commands already use the same fully qualified artifact and its zero-argument constructor.

The Paris build produced 10,734 bytes of runtime bytecode. Local deployment estimated 2,393,669 gas. The highest receipt among the full eight-tile excavation batches in the progression test used 242,352 gas. Gas varies with the starting state and loot.

Mining derives each roll from the player's address, incrementing per-player nonce, city and tile type. The result is predictable. The contract verifies eligibility and calculates rewards. Movement, hits and the existence of a rendered tile are client-side. This demo randomness is unsuitable for financial prizes.

## Phase 3 wallet integration

The existing Settings loader imports `src/blockchain/chainAdapter.ts` and calls its named `createChainAdapter(config)` factory. The adapter implements all twelve GameAdapter methods with ethers v6 and the compiled ABI. Opening chain mode requests an injected EIP-1193 wallet, switches to the configured KUB network when needed, and verifies runtime code at the address. Each write obtains the legacy gas price, checks the account and chain, sends one type 0 transaction and waits for a successful receipt before reading the player's latest state. The offer ID comes from the contract's TradeCreated log. Wallet events reload confirmed state through the existing store listener.

After deploying RelicGame, copy the root `.env.example` to `.env.local` or configure the equivalent public Vite build variables. For testnet set `VITE_KUB_CHAIN_ID=25925`, choose a verified testnet endpoint for `VITE_KUB_RPC_URL` (the tested fallback is `https://rpc-testnet.bitkubchain.io`), and set `VITE_KUB_EXPLORER_URL=https://testnet.kubscan.com`. Set `VITE_RELIC_CONTRACT_ADDRESS` to the address from the successful deployment receipt. Restart the Vite dev server or rebuild the site, then select **Settings → KUB Chain wallet**. The template address remains empty for Phase 3. After a receipt timeout or a wallet change, check wallet activity and the explorer before manually retrying a write.

Frontend typecheck and production build passed. Vitest passed 34 tests, including mocked wallet permissions, switching, unsafe balances and a stale-receipt race in the store. The six blockchain workspace tests passed, including the browser adapter driven by an injected wallet shim that routes requests to real in-memory Hardhat RelicGame transactions. Live MetaMask prompts, public KUB gas estimation and two-wallet acceptance on testnet still require a deployed instance.
