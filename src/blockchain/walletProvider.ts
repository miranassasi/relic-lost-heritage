import type { Eip1193Provider } from 'ethers';

export type WalletKind = 'kub' | 'metamask';
export const METAMASK_UNAVAILABLE = 'MetaMask is unavailable in this browser. Unlock the extension or open the game inside MetaMask Mobile.';
export type WalletProvider = Eip1193Provider & {
  isMetaMask?: boolean;
  on?: (event: string, listener: () => void) => void;
  removeListener?: (event: string, listener: () => void) => void;
};

export function walletNetwork(kind: WalletKind, env = import.meta.env) {
  const chainId = Number(env.VITE_KUB_CHAIN_ID || 96);
  if (kind === 'kub' && chainId !== 96) throw new Error('KUB Wallet uses KUB Mainnet. Choose MetaMask for Testnet.');
  if (chainId !== 96 && chainId !== 25925) throw new Error('Configure KUB Mainnet or Testnet.');
  return {
    chainId,
    rpcUrl: env.VITE_KUB_RPC_URL || (chainId === 96 ? 'https://rpc.bitkubchain.io' : 'https://rpc-testnet.bitkubchain.io'),
    explorerUrl: env.VITE_KUB_EXPLORER_URL || (chainId === 96 ? 'https://www.kubscan.com' : 'https://testnet.kubscan.com'),
  };
}

function discover(rdns: string): Promise<WalletProvider | undefined> {
  return new Promise(resolve => {
    function finish(provider?: WalletProvider) {
      clearTimeout(timeout);
      window.removeEventListener('eip6963:announceProvider', announce);
      resolve(provider);
    }
    function announce(event: Event) {
      const { info, provider } = (event as CustomEvent).detail ?? {};
      if ((info?.rdns === rdns || (rdns === 'io.metamask' && info?.rdns === 'io.metamask.flask')) && provider?.request) finish(provider);
    }
    const timeout = setTimeout(() => finish(), 400);
    window.addEventListener('eip6963:announceProvider', announce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  });
}

export async function selectWallet(kind: WalletKind, interactive: boolean) {
  const network = walletNetwork(kind);
  const injected = await discover(kind === 'kub' ? 'com.kubwallet' : 'io.metamask');
  if (injected) return { provider: injected, requestAccess: interactive };
  if (kind === 'metamask') {
    const injected = (window as Window & { ethereum?: WalletProvider & { providers?: WalletProvider[] } }).ethereum;
    const provider = injected?.providers?.find(candidate => candidate.isMetaMask) ?? injected;
    if (provider?.isMetaMask && typeof provider.request === 'function') return { provider, requestAccess: interactive };
    throw new Error(METAMASK_UNAVAILABLE);
  }
  const projectId = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID?.trim();
  if (!projectId) throw new Error('QR connection needs VITE_WALLETCONNECT_PROJECT_ID.');
  const { EthereumProvider } = await import('@walletconnect/ethereum-provider');
  const provider = await EthereumProvider.init({
    projectId, chains: [96], showQrModal: true,
    rpcMap: { 96: network.rpcUrl }, customStoragePrefix: 'relic-kub-wallet',
    metadata: { name: 'RELIC: The Lost Heritage', description: 'KUB Chain archaeology game',
      url: location.origin, icons: [location.origin + '/assets/tools/tool-sheet.webp'] },
  });
  if (provider.session && provider.session.expiry * 1000 <= Date.now()) await provider.disconnect();
  if (!provider.session) {
    if (!interactive) throw new Error('KUB Wallet session expired. Connect again.');
    await provider.connect();
  }
  return { provider: provider as WalletProvider, requestAccess: false };
}
