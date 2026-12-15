/**
 * Compile-safe injection point for Machine B's chain adapter.
 * import.meta.glob resolves to {} until src/blockchain/chainAdapter.ts exists, so this builds before merge.
 * Expected export (prompts/02): createChainAdapter(config) => GameAdapter.
 */
import type { Eip1193Provider } from 'ethers';
import type { GameAdapter } from '../shared/protocol';

export interface ChainConfig { chainId: number; rpcUrl: string; explorerUrl: string; contractAddress: string }
type ChainModule = { createChainAdapter?: (c: ChainConfig, wallet?: Eip1193Provider) => GameAdapter & { connect(interactive?: boolean): ReturnType<GameAdapter['connect']> } };

const modules = import.meta.glob<ChainModule>('../blockchain/chainAdapter.ts');
const loader = Object.values(modules)[0];

export const alternateNetwork = import.meta.env.VITE_KUB_CHAIN_ID === '25925'
  ? { url: import.meta.env.VITE_RELIC_MAINNET_URL, label: 'Play on KUB Mainnet' }
  : { url: import.meta.env.VITE_RELIC_TESTNET_DEMO_URL, label: 'Play on KUB Testnet' };

/** Public, non-secret settings only (VITE_*). Returns a reason string when incomplete. */
export function readChainConfig(env: Record<string, string | undefined> = import.meta.env): ChainConfig | string {
  const chainId = Number(env.VITE_KUB_CHAIN_ID || 96);
  const rpcUrl = env.VITE_KUB_RPC_URL?.trim() || (chainId === 96 ? 'https://rpc.bitkubchain.io' : 'https://rpc-testnet.bitkubchain.io');
  const explorerUrl = env.VITE_KUB_EXPLORER_URL?.trim() ?? '';
  const contractAddress = env.VITE_RELIC_CONTRACT_ADDRESS?.trim() ?? '';
  if (!Number.isSafeInteger(chainId) || chainId <= 0) return 'VITE_KUB_CHAIN_ID is not set.';
  if (!/^https?:\/\//.test(rpcUrl)) return 'VITE_KUB_RPC_URL is not set.';
  if (!/^0x[0-9a-fA-F]{40}$/.test(contractAddress)) return 'VITE_RELIC_CONTRACT_ADDRESS is not set.';
  return { chainId, rpcUrl, explorerUrl, contractAddress };
}

/** Why chain mode is unavailable, or null if it can be attempted. */
export function chainUnavailableReason(): string | null {
  if (!loader) return 'KUB chain adapter not merged yet (src/blockchain/chainAdapter.ts).';
  const c = readChainConfig();
  return typeof c === 'string' ? c : null;
}

export async function loadChainAdapter(wallet?: Eip1193Provider) {
  const why = chainUnavailableReason();
  if (why || !loader) throw new Error(why ?? 'Chain adapter unavailable.');
  const config = readChainConfig() as ChainConfig;
  const mod = await loader();
  if (typeof mod.createChainAdapter !== 'function') throw new Error('chainAdapter.ts does not export createChainAdapter.');
  return { adapter: mod.createChainAdapter(config, wallet), config };
}
