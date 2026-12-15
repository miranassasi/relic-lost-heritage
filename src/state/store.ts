/**
 * Single source of truth for UI + Phaser. Balances come ONLY from adapter results (snapshot);
 * neither React nor Phaser keeps its own copy. One action pending at a time.
 */
import { useSyncExternalStore } from 'react';
import type { CityId, GameAdapter, Mode, PlayerSnapshot, TileId, ToolId } from '../shared/protocol';
import { CITIES, MAX_BATCH, TOOL_IDS, city as cityDef } from './config';
import { itemIcon, itemName } from './labels';
import { LocalAdapter, type KeyValueStore, type ProfileId } from './localAdapter';
import { loadChainAdapter } from './chainLoader';
import { selectWallet, walletNetwork, type WalletKind, type WalletProvider } from '../blockchain/walletProvider';
import { CITY_FACTS, ITEM_FACTS, type Fact } from './facts';
import type { StepAction } from './guide';
import { totalDiscovered } from './rules';

export type SceneId = 'boot' | 'museum' | 'tutorial' | 'worldmap' | 'city' | 'ending';
export interface Location { scene: SceneId; city?: CityId }
export type PanelId = 'inventory' | 'workshop' | 'progress' | 'collection' | 'ranking' | 'trade' | 'settings' | 'help';
export interface Toast { id: number; text: string; kind: 'info' | 'good' | 'warn' }
export interface Dialog { speaker: string; lines: string[]; onDone?: () => void }
export interface QueuedTile { key: string; tile: TileId }
export interface ActionError { message: string; retry?: () => void; discard?: () => void }
export interface Find { seq: number; items: { itemId: number; qty: number }[]; keys: string[] }

type SessionStatus = 'disconnected' | 'connecting' | 'checking-network' | 'loading-player' | 'registration-required' | 'ready' | 'error';

export interface GameState {
  session: SessionStatus;
  walletKind?: WalletKind;
  targetChainId?: number;
  connectedChainId?: number;
  mode: Mode; profile: ProfileId; account: string | null; chainId?: number; explorerUrl?: string;
  snapshot: PlayerSnapshot | null; loading: boolean;
  pending: string | null; error: ActionError | null; lastTx?: string;
  queue: { city: CityId; tiles: QueuedTile[] } | null;
  location: Location; panel: PanelId | null; panelCity?: CityId;
  selectedTool: ToolId; toasts: Toast[]; dialog: Dialog | null; lastFind: Find | null;
  fact: Fact | null;
}

const UI_KEY = 'relic.ui.v1';
const browserStore: KeyValueStore = typeof localStorage !== 'undefined' ? localStorage : { getItem: () => null, setItem: () => {}, removeItem: () => {} };

function readUi(): { profile: ProfileId } {
  try { const u = JSON.parse(browserStore.getItem(UI_KEY) ?? '{}'); return { profile: u.profile === 'B' ? 'B' : 'A' }; }
  catch { return { profile: 'A' }; }
}

let state: GameState = {
  session: 'disconnected', mode: 'local', profile: readUi().profile, account: null, snapshot: null, loading: true,
  pending: null, error: null, queue: null, location: { scene: 'boot' }, panel: null,
  selectedTool: TOOL_IDS.shovel, toasts: [], dialog: null, lastFind: null, fact: null,
};

// ---------- first-time help flags (UI only, never game state) ----------
const HELP_KEY = 'relic.help.v1';
interface HelpFlags { howTo: boolean; board: boolean; seen: string[] }
function readHelp(): HelpFlags {
  try { const h = JSON.parse(browserStore.getItem(HELP_KEY) ?? '{}'); return { howTo: !!h.howTo, board: !!h.board, seen: Array.isArray(h.seen) ? h.seen : [] }; }
  catch { return { howTo: false, board: false, seen: [] }; }
}
export const help = {
  get: readHelp,
  mark(patch: Partial<Omit<HelpFlags, 'seen'>> & { seenId?: string }) {
    const h = readHelp();
    const next = { ...h, ...patch, seen: patch.seenId && !h.seen.includes(patch.seenId) ? [...h.seen, patch.seenId] : h.seen };
    delete (next as { seenId?: string }).seenId;
    browserStore.setItem(HELP_KEY, JSON.stringify(next));
  },
};
let sessionVersion = 0;
let adapter: GameAdapter = new LocalAdapter(state.profile, browserStore);
const listeners = new Set<() => void>();
const claimed = new Set<string>(); // board tile keys already queued/rewarded in this session
let toastSeq = 0; let findSeq = 0;

function set(patch: Partial<GameState>) { state = { ...state, ...patch }; listeners.forEach((l) => l()); }
export const store = {
  get: () => state,
  subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
};
export function useGame<T>(sel: (s: GameState) => T): T { return useSyncExternalStore(store.subscribe, () => sel(state)); }

// ---------- UI helpers ----------
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: ++toastSeq, text, kind };
  set({ toasts: [...state.toasts, t].slice(-4) });
  setTimeout(() => set({ toasts: state.toasts.filter((x) => x.id !== t.id) }), kind === 'warn' ? 5000 : 3500);
}
export function openPanel(panel: PanelId | null, panelCity?: CityId) { set({ panel, panelCity }); }
export function showDialog(d: Dialog) { set({ dialog: d }); }
export function closeDialog() { const d = state.dialog; set({ dialog: null }); d?.onDone?.(); }
export function selectTool(t: ToolId) { set({ selectedTool: t }); }
export const inputBlocked = () => state.panel !== null || state.dialog !== null || state.fact !== null;

// ---------- knowledge cards ----------
const factQueue: Fact[] = [];
export function queueFact(f: Fact) {
  if (state.fact?.id === f.id || factQueue.some((q) => q.id === f.id)) return;
  if (state.fact) factQueue.push(f); else set({ fact: f });
}
export function closeFact() { set({ fact: factQueue.shift() ?? null }); }

/** Execute a guide step's action button. */
export function performStep(a: StepAction) {
  if (a.kind === 'travel') void travel({ scene: a.scene, city: a.city });
  else if (a.kind === 'panel') openPanel(a.panel);
  else if (a.kind === 'restore') void restore(a.city);
}

export async function travel(loc: Location) {
  const version = sessionVersion;
  if (state.queue?.tiles.length) await flushQueue();
  if (version !== sessionVersion) return;
  if (state.queue?.tiles.length) { toast('Submit or discard pending tiles before leaving.', 'warn'); return; }
  set({ location: loc, panel: null });
  if (loc.scene === 'city' && loc.city) {
    const f = CITY_FACTS[loc.city];
    if (!readHelp().seen.includes(f.id)) {
      help.mark({ seenId: f.id });
      setTimeout(() => { if (version === sessionVersion) queueFact(f); }, 3300);
    }
  }
}

// ---------- adapter plumbing ----------
function describeChanges(before: PlayerSnapshot | null, after: PlayerSnapshot) {
  if (!before) return;
  for (const c of CITIES) {
    const i = c.id - 1; const was = before.achievementMasks[i] ?? 0; const now = after.achievementMasks[i] ?? 0;
    for (let bit = 0; bit < 4; bit++) if (!(was & (1 << bit)) && now & (1 << bit)) toast(`🏅 ${c.name}: goal ${bit + 1} complete (+20 coins, +50 XP)`, 'good');
  }
  if (after.unlockedCity > before.unlockedCity && after.unlockedCity > 0) {
    const name = cityDef(after.unlockedCity as CityId).name;
    toast(`🗺️ ${name} unlocked${after.unlockedCity === 2 ? ' — Drill T1 received' : ''}!`, 'good');
  }
}

function friendly(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  if (/user rejected|denied|ACTION_REJECTED/i.test(m)) return 'Transaction rejected in wallet.';
  return m.length > 220 ? `${m.slice(0, 220)}…` : m;
}

/** Runs one adapter action. Rewards are applied only from the adapter's confirmed snapshot. */
async function run(label: string, fn: () => Promise<{ snapshot: PlayerSnapshot; txHash?: string }>, opts: { flushFirst?: boolean; retry?: () => void } = {}): Promise<boolean> {
  if (state.pending) { toast(`Please wait: ${state.pending}`, 'warn'); return false; }
  const version = sessionVersion;
  if (opts.flushFirst && state.queue?.tiles.length) {
    await flushQueue();
    if (version !== sessionVersion || state.queue?.tiles.length || state.pending) return false;
  }
  const before = state.snapshot;
  set({ pending: state.mode === 'chain' ? `${label} — waiting for KUB confirmation…` : `${label}…`, error: null });
  try {
    const r = await fn();
    if (version !== sessionVersion) return false;
    set({ snapshot: r.snapshot, pending: null, lastTx: r.txHash ?? state.lastTx });
    describeChanges(before, r.snapshot);
    if (before) for (const [id, f] of Object.entries(ITEM_FACTS)) {
      if (totalDiscovered(before, Number(id)) === 0 && totalDiscovered(r.snapshot, Number(id)) > 0)
        setTimeout(() => { if (version === sessionVersion) queueFact(f); }, 900);
    }
    if (r.snapshot.finished && !before?.finished)
      setTimeout(() => { if (version === sessionVersion) void travel({ scene: 'ending' }); }, 1200);
    return true;
  } catch (e) {
    if (version !== sessionVersion) return false;
    set({ pending: null, error: { message: `${label} failed: ${friendly(e)}`, retry: opts.retry } });
    return false;
  }
}

const WALLET_KEY = import.meta.env.VITE_KUB_CHAIN_ID === '25925' ? 'relic.wallet.testnet.v1' : 'relic.wallet.v1';
let stopWatching: (() => void) | undefined;

function clearSession() {
  sessionVersion++;
  stopWatching?.();
  stopWatching = undefined;
  flushing = null;
  claimed.clear();
  factQueue.length = 0;
  set({ queue: null, snapshot: null, pending: null, account: null, chainId: undefined,
    targetChainId: undefined, connectedChainId: undefined, explorerUrl: undefined, error: null, lastTx: undefined, lastFind: null, panel: null,
    dialog: null, fact: null, toasts: [], location: { scene: 'boot' } });
}

export function logout() {
  browserStore.removeItem(WALLET_KEY);
  clearSession();
  set({ session: 'disconnected', walletKind: undefined, loading: false });
}

export function restoreWallet() {
  const kind = browserStore.getItem(WALLET_KEY);
  if (kind === 'kub' || kind === 'metamask') return connectWallet(kind, false);
}

export async function connectWallet(kind: WalletKind, interactive = true, existingProvider?: WalletProvider) {
  clearSession();
  const version = sessionVersion;
  set({ session: 'connecting', walletKind: kind, mode: 'chain', loading: true });
  try {
    const network = walletNetwork(kind);
    set({ targetChainId: network.chainId });
    const { provider, requestAccess } = existingProvider
      ? { provider: existingProvider, requestAccess: false }
      : await selectWallet(kind, interactive);
    if (version !== sessionVersion) return;
    const { authorizeWallet } = await import('../blockchain/chainAdapter');
    if (version !== sessionVersion) return;
    if (!requestAccess) watchWallet(provider, kind);
    set({ session: 'checking-network' });
    const account = await authorizeWallet(provider, network, requestAccess, connectedChainId => {
      if (version === sessionVersion) set({ connectedChainId });
    });
    if (version !== sessionVersion) return;
    browserStore.setItem(WALLET_KEY, kind);
    if (requestAccess) watchWallet(provider, kind);
    set({ account, chainId: network.chainId, explorerUrl: network.explorerUrl, session: 'loading-player' });
    const { adapter: active } = await loadChainAdapter(provider);
    if (version !== sessionVersion) return;
    const connected = await active.connect(false);
    const snapshot = await active.getPlayer();
    if (version !== sessionVersion) return;
    adapter = active;
    set({ account: connected.account, chainId: connected.chainId, snapshot, loading: false,
      session: snapshot.registered ? 'ready' : 'registration-required' });
  } catch (e) {
    if (version !== sessionVersion) return;
    const rejected = (e as { code?: number })?.code === 4001;
    set({ session: 'error', loading: false,
      error: { message: rejected ? 'Wallet connection declined.' : friendly(e) } });
  }
}

function watchWallet(provider: WalletProvider, kind: WalletKind) {
  const reload = () => void connectWallet(kind, false, provider);
  const disconnect = () => {
    logout();
    set({ session: 'error', error: { message: 'Wallet disconnected. Connect again to continue.' } });
  };
  provider.on?.('accountsChanged', reload);
  provider.on?.('chainChanged', reload);
  provider.on?.('disconnect', disconnect);
  stopWatching = () => {
    provider.removeListener?.('accountsChanged', reload);
    provider.removeListener?.('chainChanged', reload);
    provider.removeListener?.('disconnect', disconnect);
  };
}

export async function setMode(mode: Mode) {
  if (state.pending) { toast('Wait for the pending action first.', 'warn'); return; }
  if (mode === 'chain') { logout(); return; }
  logout();
  const version = sessionVersion;
  adapter = new LocalAdapter(state.profile, browserStore);
  const active = adapter;
  set({ mode, loading: true, session: 'loading-player' });
  try {
    const { account } = await active.connect();
    const snapshot = await active.getPlayer();
    if (version === sessionVersion) set({ account, snapshot, loading: false, session: 'ready' });
  } catch (e) {
    if (version === sessionVersion) set({ loading: false, session: 'error', error: { message: friendly(e) } });
  }
}

export async function switchProfile(profile: ProfileId) {
  if (state.mode !== 'local') return;
  browserStore.setItem(UI_KEY, JSON.stringify({ profile }));
  set({ profile });
  await setMode('local');
}

export function resetLocalSave() {
  LocalAdapter.resetAll(browserStore);
  browserStore.removeItem(HELP_KEY);
  claimed.clear();
  void setMode('local');
  toast('Local save reset.', 'info');
}

// ---------- game actions ----------
export async function register() {
  if (state.mode === 'chain' && state.session !== 'registration-required') return false;
  const version = sessionVersion;
  const ok = await run('Register explorer', () => adapter.register());
  if (ok && version === sessionVersion && state.mode === 'chain' && state.snapshot?.registered)
    set({ session: 'ready' });
  return ok;
}
export const completeTutorial = () => run('Claim tutorial letter', () => adapter.completeTutorial());
export const sell = (itemId: number, qty: number) => run(`Sell ${qty} × ${itemName(itemId)}`, () => adapter.sell(itemId, qty), { flushFirst: true });
export const upgrade = (tool: ToolId) => run('Upgrade tool', () => adapter.upgrade(tool), { flushFirst: true });
export const restore = (c: CityId) => run(`Restore ${cityDef(c).name}`, () => adapter.restore(c), { flushFirst: true });
export async function createTrade(give: number, giveQty: number, want: number, wantQty: number): Promise<string | null> {
  let offerId: string | null = null;
  const ok = await run('Create trade offer', async () => { const r = await adapter.createTrade(give, giveQty, want, wantQty); offerId = r.offerId; return r; }, { flushFirst: true });
  return ok ? offerId : null;
}
export const acceptTrade = (id: string) => run(`Accept offer #${id}`, () => adapter.acceptTrade(id), { flushFirst: true });
export const cancelTrade = (id: string) => run(`Cancel offer #${id}`, () => adapter.cancelTrade(id), { flushFirst: true });
export const getTrade = (id: string) => adapter.getTrade(id);
export const listLocalTrades = () => (adapter instanceof LocalAdapter ? adapter.listTrades() : null);
export const localPlayer = (p: ProfileId) => { try { return LocalAdapter.loadState(browserStore, p).snapshot; } catch { return null; } };

export const isClaimed = (key: string) => claimed.has(key);

/** Queue a depleted board tile. Local mode submits immediately; chain mode batches up to 8. */
export function queueTile(c: CityId, key: string, tile: TileId): boolean {
  if (claimed.has(key)) return false;
  const q = state.queue && state.queue.city === c ? state.queue : { city: c, tiles: [] };
  if (q.tiles.length >= MAX_BATCH) { toast('Batch full — submit it first.', 'warn'); return false; }
  claimed.add(key);
  set({ queue: { city: c, tiles: [...q.tiles, { key, tile }] } });
  if (state.mode === 'local' || state.queue!.tiles.length >= MAX_BATCH) void flushQueue();
  return true;
}

let flushing: Promise<void> | null = null;
export function flushQueue(): Promise<void> {
  if (flushing) return flushing.then(() => (state.queue?.tiles.length && state.mode === 'local' ? flushQueue() : undefined));
  const q = state.queue;
  if (!q || q.tiles.length === 0) return Promise.resolve();
  const version = sessionVersion;
  const batch = q.tiles.slice(0, MAX_BATCH);
  flushing = (async () => {
    const before = state.snapshot;
    const ok = await run(`Excavate ${batch.length} tile${batch.length > 1 ? 's' : ''}`, () => adapter.excavate(q.city, batch.map((t) => t.tile)), {
      retry: () => void flushQueue(),
    });
    if (version !== sessionVersion) return;
    if (ok) {
      const rest = (state.queue?.tiles ?? []).filter((t) => !batch.includes(t));
      set({ queue: rest.length ? { city: q.city, tiles: rest } : null });
      const after = state.snapshot!;
      const items = after.inventory.map((n, i) => ({ itemId: i, qty: n - (before?.inventory[i] ?? 0) })).filter((x) => x.qty > 0);
      set({ lastFind: { seq: ++findSeq, items, keys: batch.map((t) => t.key) } });
      if (items.length) toast(`Found: ${items.map((x) => `${itemIcon(x.itemId)} ${itemName(x.itemId)}${x.qty > 1 ? ` ×${x.qty}` : ''}`).join(', ')}`, 'good');
    } else if (state.error) {
      set({ error: { ...state.error, discard: () => discardQueue() } });
    }
  })().finally(() => { if (version === sessionVersion) flushing = null; });
  return flushing.then(() => (ok2() ? flushQueue() : undefined));
  function ok2() { return version === sessionVersion && state.mode === 'local' && !state.error && !!state.queue?.tiles.length; }
}

/** Drop unsubmitted tiles: they grant nothing (keys stay claimed so they cannot be re-queued). */
export function discardQueue() { set({ queue: null, error: null }); toast('Pending tiles discarded — no reward granted.', 'info'); }
export const dismissError = () => set({ error: null });

if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as { __relic: unknown }).__relic = { store, travel, queueTile };
