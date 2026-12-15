/**
 * LOCAL DEMO adapter: implements GameAdapter against browser storage. Nothing here touches a chain,
 * and local state is never imported into chain mode. Two local profiles (A/B) exist only so the
 * escrow trade flow can be demonstrated offline; this is clearly labelled as a local simulation.
 */
import type { ActionResult, CityId, GameAdapter, PlayerSnapshot, TileId, ToolId, TradeOffer } from '../shared/protocol';
import * as R from './rules';

export const SAVE_VERSION = 1;
export const SAVE_PREFIX = 'relic.local.v1';
export type ProfileId = 'A' | 'B';
export const PROFILES: ProfileId[] = ['A', 'B'];

/** Minimal Storage subset so tests can inject an in-memory store. */
export interface KeyValueStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }

interface SaveFile { version: number; state: R.LocalState }
interface TradeBook { version: number; nextId: number; offers: R.StoredOffer[] }

export const profileKey = (p: ProfileId) => `${SAVE_PREFIX}.profile.${p}`;
export const TRADES_KEY = `${SAVE_PREFIX}.trades`;
export const accountFor = (p: ProfileId) => `local-explorer-${p}`;

function isSnapshot(x: unknown): x is PlayerSnapshot {
  const s = x as PlayerSnapshot;
  return !!s && typeof s.coins === 'number' && Array.isArray(s.inventory) && s.inventory.length === 17
    && Array.isArray(s.discovered) && s.discovered.length === 3 && Array.isArray(s.toolLevels) && s.toolLevels.length === 4;
}

export class LocalAdapter implements GameAdapter {
  readonly mode = 'local' as const;
  constructor(readonly profile: ProfileId, private store: KeyValueStore, private rng: R.Rng = Math.random) {}

  static loadState(store: KeyValueStore, p: ProfileId): R.LocalState {
    const raw = store.getItem(profileKey(p));
    if (!raw) return R.newLocalState();
    try {
      const f = JSON.parse(raw) as SaveFile;
      if (f.version !== SAVE_VERSION || !isSnapshot(f.state?.snapshot)) throw new Error('bad save');
      return { snapshot: f.state.snapshot, pity: f.state.pity ?? [0, 0, 0] };
    } catch {
      throw new Error('Local save is corrupt or from another version. Use Settings → Reset local save.');
    }
  }
  private load(p: ProfileId = this.profile) { return LocalAdapter.loadState(this.store, p); }
  private save(s: R.LocalState, p: ProfileId = this.profile) {
    this.store.setItem(profileKey(p), JSON.stringify({ version: SAVE_VERSION, state: s } satisfies SaveFile));
  }
  private loadTrades(): TradeBook {
    const raw = this.store.getItem(TRADES_KEY);
    if (!raw) return { version: SAVE_VERSION, nextId: 1, offers: [] };
    const b = JSON.parse(raw) as TradeBook;
    if (b.version !== SAVE_VERSION || !Array.isArray(b.offers)) throw new Error('Local trade book is corrupt. Reset local save.');
    return b;
  }
  private saveTrades(b: TradeBook) { this.store.setItem(TRADES_KEY, JSON.stringify(b)); }

  private apply(fn: (s: R.LocalState) => R.LocalState): ActionResult {
    const next = fn(this.load());
    this.save(next);
    return { snapshot: R.cloneState(next).snapshot };
  }

  async connect() { return { account: accountFor(this.profile) }; }
  async getPlayer(): Promise<PlayerSnapshot> { return R.cloneState(this.load()).snapshot; }
  async register() { return this.apply(R.register); }
  async completeTutorial() { return this.apply(R.completeTutorial); }
  async excavate(city: CityId, tiles: TileId[]) { return this.apply((s) => R.excavate(s, city, tiles, this.rng)); }
  async sell(itemId: number, quantity: number) { return this.apply((s) => R.sellItem(s, itemId, quantity)); }
  async upgrade(tool: ToolId) { return this.apply((s) => R.upgradeTool(s, tool)); }
  async restore(city: CityId) { return this.apply((s) => R.restoreCity(s, city)); }

  async createTrade(giveItem: number, giveQty: number, wantItem: number, wantQty: number) {
    const book = this.loadTrades();
    const next = R.createOffer(this.load(), giveItem, giveQty, wantItem, wantQty);
    const id = String(book.nextId);
    book.offers.push({ id, maker: accountFor(this.profile), makerProfile: this.profile, giveItem, giveQty, wantItem, wantQty, status: 'open' });
    book.nextId += 1;
    this.save(next); this.saveTrades(book);
    return { snapshot: R.cloneState(next).snapshot, offerId: id };
  }

  private findOffer(book: TradeBook, offerId: string): R.StoredOffer {
    if (!/^\d+$/.test(offerId.trim())) throw new R.RuleError('Offer ID must be a whole number.');
    const o = book.offers.find((x) => x.id === offerId.trim());
    if (!o) throw new R.RuleError(`No local offer #${offerId}.`);
    return o;
  }

  async acceptTrade(offerId: string) {
    const book = this.loadTrades();
    const offer = this.findOffer(book, offerId);
    const makerProfile = offer.makerProfile as ProfileId;
    if (makerProfile === this.profile) throw new R.RuleError('You cannot accept your own offer.');
    const { maker, taker } = R.acceptOffer(offer, this.load(makerProfile), this.load(), this.profile);
    offer.status = 'accepted'; // status set before balances are persisted
    this.saveTrades(book); this.save(maker, makerProfile); this.save(taker);
    return { snapshot: R.cloneState(taker).snapshot };
  }

  async cancelTrade(offerId: string) {
    const book = this.loadTrades();
    const offer = this.findOffer(book, offerId);
    const maker = R.cancelOffer(offer, this.load(), this.profile);
    offer.status = 'cancelled';
    this.saveTrades(book); this.save(maker);
    return { snapshot: R.cloneState(maker).snapshot };
  }

  async getTrade(offerId: string): Promise<TradeOffer> {
    const { makerProfile: _m, ...o } = this.findOffer(this.loadTrades(), offerId);
    return { ...o };
  }

  /** All local offers (local-only helper for the trade panel). */
  listTrades(): R.StoredOffer[] { return this.loadTrades().offers.slice().reverse(); }

  /** Wipes every local profile and the local trade book. */
  static resetAll(store: KeyValueStore) {
    for (const p of PROFILES) store.removeItem(profileKey(p));
    store.removeItem(TRADES_KEY);
  }
}

export function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
}
