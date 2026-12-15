import { beforeEach, expect, it, vi } from 'vitest';
import { newLocalState } from '../state/rules';
import { loadChainAdapter } from '../state/chainLoader';
import { selectWallet } from './walletProvider';
import * as S from '../state/store';

const storage = vi.hoisted(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  });
  return data;
});
vi.mock('../state/chainLoader', () => ({ loadChainAdapter: vi.fn() }));
vi.mock('./walletProvider', () => ({
  selectWallet: vi.fn(),
  walletNetwork: () => ({ chainId: 96, rpcUrl: '', explorerUrl: '' }),
}));

const a = '0x' + '11'.repeat(20);
const b = '0x' + '22'.repeat(20);
const newPlayer = newLocalState().snapshot;
const registered = { ...newPlayer, registered: true, coins: 100 };

function fixture() {
  let account = a;
  let chain = '0x60';
  const players = new Map([[a, registered]]);
  const listeners = new Map<string, () => void>();
  const provider = {
    on: (event: string, fn: () => void) => listeners.set(event, fn),
    removeListener: (event: string) => listeners.delete(event),
    request: vi.fn(async ({ method }: { method: string }) => {
      if (method === 'eth_chainId') return chain;
      if (method === 'wallet_switchEthereumChain') return null;
      return account ? [account] : [];
    }),
  };
  const register = vi.fn(async () => {
    players.set(account, registered);
    return { snapshot: registered, txHash: 'hash' };
  });
  vi.mocked(selectWallet).mockImplementation(async (_, interactive) => ({ provider, requestAccess: interactive }));
  vi.mocked(loadChainAdapter).mockResolvedValue({
    adapter: { connect: async () => ({ account, chainId: 96 }), getPlayer: async () => players.get(account) ?? newPlayer, register },
    config: { explorerUrl: '' },
  } as unknown as Awaited<ReturnType<typeof loadChainAdapter>>);
  return { provider, register, players,
    account: (value: string) => { account = value; listeners.get('accountsChanged')?.(); },
    chain: (value: string) => { chain = value; listeners.get('chainChanged')?.(); },
    disconnect: () => listeners.get('disconnect')?.(),
  };
}

beforeEach(() => { S.logout(); vi.resetAllMocks(); storage.clear(); });

it('connects a returning player and restores silently until logout', async () => {
  const { provider, register } = fixture();
  await S.connectWallet('metamask');
  expect(S.store.get()).toMatchObject({ session: 'ready', account: a, snapshot: registered });
  expect(provider.request).toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
  provider.request.mockClear();
  await S.restoreWallet();
  expect(S.store.get().session).toBe('ready');
  expect(provider.request).not.toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
  S.logout();
  provider.request.mockClear();
  vi.mocked(selectWallet).mockClear();
  expect(S.restoreWallet()).toBeUndefined();
  expect(selectWallet).not.toHaveBeenCalled();
  expect(provider.request).not.toHaveBeenCalled();
  expect(S.store.get()).toMatchObject({ session: 'disconnected', snapshot: null, account: null });
  expect(register).not.toHaveBeenCalled();
});

it('isolates accounts and only registers when requested', async () => {
  const wallet = fixture();
  await S.connectWallet('metamask');
  wallet.account(b);
  expect(S.store.get().snapshot).toBeNull();
  await vi.waitFor(() => expect(S.store.get().session).toBe('registration-required'));
  expect(wallet.register).not.toHaveBeenCalled();
  await S.register();
  expect(S.store.get()).toMatchObject({ session: 'ready', account: b, snapshot: registered });
  wallet.disconnect();
  expect(S.store.get()).toMatchObject({ session: 'error', account: null, snapshot: null });
});

it('clears snapshots on wrong network and reloads when the network returns', async () => {
  const wallet = fixture();
  await S.connectWallet('metamask');
  wallet.provider.request.mockClear();
  wallet.chain('0x6545');
  await vi.waitFor(() => expect(S.store.get().error?.message).toMatch(/Wrong network/));
  expect(S.store.get()).toMatchObject({ targetChainId: 96, connectedChainId: 25925, snapshot: null });
  expect(wallet.provider.request).not.toHaveBeenCalledWith({ method: 'wallet_switchEthereumChain' });
  expect(wallet.provider.request).not.toHaveBeenCalledWith({ method: 'eth_requestAccounts' });
  wallet.chain('0x60');
  await vi.waitFor(() => expect(S.store.get()).toMatchObject({ connectedChainId: 96, snapshot: registered }));
  wallet.account('');
  await vi.waitFor(() => expect(S.store.get().session).toBe('error'));
  expect(S.store.get().snapshot).toBeNull();
});

it('handles declined and unavailable wallets with a local demo fallback', async () => {
  fixture();
  vi.mocked(selectWallet).mockRejectedValueOnce({ code: 4001 }).mockRejectedValueOnce(new Error('Wallet session expired.'));
  await S.connectWallet('kub');
  expect(S.store.get().error?.message).toMatch(/declined/);
  await S.connectWallet('kub');
  expect(S.store.get().error?.message).toMatch(/expired/);
  await S.setMode('local');
  expect(S.store.get()).toMatchObject({ mode: 'local', session: 'ready' });
  expect(S.store.get().account).not.toBe(a);
});

it('discards an old registration receipt after an account change', async () => {
  const wallet = fixture();
  wallet.players.delete(a);
  await S.connectWallet('metamask');
  let resolve!: (result: { snapshot: typeof registered; txHash: string }) => void;
  wallet.register.mockReturnValueOnce(new Promise(r => { resolve = r; }));
  const old = S.register();
  wallet.account(b);
  await vi.waitFor(() => expect(S.store.get().account).toBe(b));
  resolve({ snapshot: registered, txHash: 'old' });
  expect(await old).toBe(false);
  expect(S.store.get().snapshot?.registered).toBe(false);
  expect(S.store.get().lastTx).toBeUndefined();
});
