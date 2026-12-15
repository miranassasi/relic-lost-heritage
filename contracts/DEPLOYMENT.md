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

Hardhat 3.25.0 loads the pinned solc-js 0.8.39. The [AI Arcade Builder Hub](https://builder-hub-three.vercel.app/llms-full.txt) specifies Istanbul bytecode and legacy transactions. The compiler uses optimization with 200 runs. The smoke test runs on the in-memory Istanbul network (31337) and verifies deployment and a storage write with legacy transactions.

## KUB L1 network checks

The [KUB network guide](https://docs.kubchain.com/about-kub/connect-to-kub) lists these public defaults. Run `npm run check:rpc` to request only `eth_chainId` from the public networks.

| Hardhat network | Chain ID | RPC | Explorer |
| --- | --- | --- | --- |
| kubTestnet | 25925 (0x6545) | https://rpc-testnet.kubchain.io | https://testnet.kubscan.com |
| kubMainnet | 96 (0x60) | https://rpc.kubchain.io | https://kubscan.com |

On 2026-12-15 the mainnet RPC returned 96. The testnet default failed DNS resolution on Machine B. The read-only check reported that failure and confirmed 25925 through the previous KUB endpoint, `https://rpc-testnet.bitkubchain.io`. Deployment never switches endpoints automatically. If the default still fails, an approved testnet RPC can be set explicitly with `KUB_RPC_URL` and `KUB_CHAIN_ID=25925`.

## MetaMask deployment on localhost

From the repository root, run:

```sh
npm --prefix contracts run compile
npm --prefix contracts run export:abi
node contracts/tools/metamask/server.mjs
```

Open `http://127.0.0.1:4174/` in your MetaMask browser. Connect to display the same account's balance and current gas estimate on both KUB networks. Testnet deployment review is enabled while MetaMask is on chain 25925 and the account can cover the displayed fee cap. After team approval, select **Review Testnet deployment in MetaMask**. Review the network and fee in MetaMask before confirming. The page displays the transaction hash. Use KUB Scan to check the receipt and record the contract address. The Mainnet panel runs read-only checks.

Copy `contracts/tools/metamask/testnet.env.example` to `.env.testnet.local` and `contracts/tools/metamask/mainnet.env.example` to `.env.mainnet.local`. Set each address from its confirmed receipt. Use `npm run dev -- --mode testnet` or `npm run build -- --mode mainnet` to select the matching file. Vite also loads general `.env.local` settings, so keep network-specific overrides in the mode files. For WalletConnect mobile pairing, set the Mainnet template's Reown Project ID and allow the frontend origin in Reown. The Builder Hub asks teams to create their own project.

## Testnet demo

The verified Testnet contract is recorded in [kub-testnet.json](deployments/kub-testnet.json). Use the [Testnet environment template](tools/metamask/testnet.env.example) and select **Play Testnet Demo (MetaMask)** on the Testnet build. Two wallets need tKUB, a completed tutorial and tradeable items to complete an escrow trade.

When hosting both builds together, build the Testnet copy with `npm run build -- --mode testnet --base /testnet/` and deploy it under `/testnet/`. Set `VITE_RELIC_TESTNET_DEMO_URL=/testnet/` for the Mainnet build and `VITE_RELIC_MAINNET_URL=/` for the Testnet build to show links between the two gateways and in Settings.

## Mainnet review and submission

After verifying the Testnet receipt and a live login, registration, tutorial, mining, and refresh, check the Mainnet balance and gas quote for the selected account. After explicit approval for Mainnet, stop the read-only utility and restart it with `node contracts/tools/metamask/server.mjs --enable-mainnet-review`. Open the same loopback URL, select Mainnet chain 96 in MetaMask, review the current gas estimate, and confirm the legacy deployment in MetaMask. Verify the deployment receipt and compare the deployed bytecode with the Istanbul build before setting the frontend address.

For Vercel, import the GitHub repository, select the Vite preset and repository root, use `npm run build` as the build command and `dist` as the output directory. Use the [Mainnet template](tools/metamask/mainnet.env.example) for Production values. Fill `VITE_RELIC_CONTRACT_ADDRESS` from the verified Mainnet receipt. Add the production origin to Reown if using QR/mobile pairing. A preview of `feature/blockchain` can use these settings before approving PR #4. Set the final production deployment from the reviewed branch and verify the deployed URL with a real wallet.

Record the Mainnet contract address and a confirmed gameplay transaction from the production frontend, such as registration or excavation. Submit those links with the playable URL, source repository, demo video, and KUB Developer Center project link. Include the game pitch, screenshots and AI tools used. The in-game item balances and escrow trades are maintained by RelicGame.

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
