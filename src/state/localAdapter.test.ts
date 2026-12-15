import { describe, expect, it } from 'vitest';
import { itemId } from './config';
import { LocalAdapter, memoryStore, profileKey } from './localAdapter';
import { seededRng } from './rules';

async function ready(profile: 'A' | 'B', store = memoryStore()) {
  const a = new LocalAdapter(profile, store, seededRng(5));
  await a.register(); await a.completeTutorial();
  return a;
}
const give = async (a: LocalAdapter, store: ReturnType<typeof memoryStore>, key: string, n: number) => {
  const raw = JSON.parse(store.getItem(profileKey(a.profile))!);
  raw.state.snapshot.inventory[itemId(key)] = n;
  store.setItem(profileKey(a.profile), JSON.stringify(raw));
};

describe('LocalAdapter', () => {
  it('persists a versioned save and reloads it', async () => {
    const store = memoryStore();
    const a = await ready('A', store);
    await a.excavate(1, [0, 0]);
    const b = new LocalAdapter('A', store);
    expect((await b.getPlayer()).mined).toEqual([2, 0, 0]);
    expect(JSON.parse(store.getItem(profileKey('A'))!).version).toBe(1);
  });
  it('keeps profiles separate', async () => {
    const store = memoryStore();
    await ready('A', store);
    expect((await new LocalAdapter('B', store).getPlayer()).registered).toBe(false);
  });
  it('rejects a corrupt save with an actionable message', async () => {
    const store = memoryStore(); store.setItem(profileKey('A'), '{"version":0}');
    await expect(new LocalAdapter('A', store).getPlayer()).rejects.toThrow(/Reset local save/);
  });
  it('escrow trade: create escrows, other profile accepts atomically, no double accept', async () => {
    const store = memoryStore();
    const a = await ready('A', store); const b = await ready('B', store);
    await give(a, store, 'stone', 5); await give(b, store, 'iron', 2);
    const { offerId, snapshot } = await a.createTrade(itemId('stone'), 4, itemId('iron'), 2);
    expect(snapshot.inventory[itemId('stone')]).toBe(1);
    await expect(a.acceptTrade(offerId)).rejects.toThrow(/own offer/);
    const r = await b.acceptTrade(offerId);
    expect(r.snapshot.inventory[itemId('stone')]).toBe(4);
    expect(r.snapshot.inventory[itemId('iron')]).toBe(0);
    expect((await a.getPlayer()).inventory[itemId('iron')]).toBe(2);
    expect((await a.getTrade(offerId)).status).toBe('accepted');
    await expect(b.acceptTrade(offerId)).rejects.toThrow(/not open/);
    await expect(a.cancelTrade(offerId)).rejects.toThrow(/not open/);
  });
  it('cancel: maker only, returns escrow once; quest items and bad ids rejected', async () => {
    const store = memoryStore();
    const a = await ready('A', store); const b = await ready('B', store);
    await give(a, store, 'clay', 3);
    const { offerId } = await a.createTrade(itemId('clay'), 3, itemId('stone'), 1);
    await expect(b.cancelTrade(offerId)).rejects.toThrow(/Only the maker/);
    expect((await a.cancelTrade(offerId)).snapshot.inventory[itemId('clay')]).toBe(3);
    await expect(a.cancelTrade(offerId)).rejects.toThrow(/not open/);
    await expect(a.createTrade(itemId('mysterious_letter'), 1, itemId('stone'), 1)).rejects.toThrow(/Quest/);
    await expect(a.createTrade(itemId('clay'), 1, itemId('clay'), 1)).rejects.toThrow(/differ/);
    await expect(b.acceptTrade('abc')).rejects.toThrow(/whole number/);
    await expect(b.acceptTrade('999')).rejects.toThrow(/No local offer/);
  });
});
