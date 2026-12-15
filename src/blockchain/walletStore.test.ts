import { afterEach, expect, it, vi } from 'vitest';
import { newLocalState } from '../state/rules';
import { loadChainAdapter } from '../state/chainLoader';
import * as S from '../state/store';

vi.hoisted(() => vi.stubGlobal('localStorage', undefined));
vi.mock('../state/chainLoader', () => ({ loadChainAdapter: vi.fn() }));
afterEach(() => vi.unstubAllGlobals());

it('discards an old receipt while a new account has its own pending action', async () => {
  const listeners = new Map<string, () => void>();
  vi.stubGlobal('ethereum', { on: (event: string, fn: () => void) => listeners.set(event, fn) });
  let account = 'A';
  const player = { ...newLocalState().snapshot, registered: true };
  type Response = { snapshot: typeof player; txHash: string };
  let resolveFirst!: (r: Response) => void;
  const first = new Promise<Response>(resolve => { resolveFirst = resolve; });
  let resolveSecond!: (r: Response) => void;
  const second = new Promise<Response>(resolve => { resolveSecond = resolve; });
  const register = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
  vi.mocked(loadChainAdapter).mockResolvedValue({
    adapter: { connect: async () => ({ account, chainId: 96 }), getPlayer: async () => player, register },
    config: { explorerUrl: '' },
  } as unknown as Awaited<ReturnType<typeof loadChainAdapter>>);
  await S.setMode('chain');
  const old = S.register();
  account = 'B';
  listeners.get('accountsChanged')!();
  expect(S.store.get().snapshot).toBeNull();
  await vi.waitFor(() => expect(S.store.get().account).toBe('B'));
  const current = S.register();
  resolveFirst({ snapshot: { ...player, coins: 999 }, txHash: 'old' });
  expect(await old).toBe(false);
  expect(S.store.get().snapshot?.coins).toBe(0);
  expect(S.store.get().pending).toBeTruthy();
  resolveSecond({ snapshot: { ...player, coins: 100 }, txHash: 'new' });
  expect(await current).toBe(true);
  expect(S.store.get().lastTx).toBe('new');
});
