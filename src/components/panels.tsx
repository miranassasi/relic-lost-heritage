import { useEffect, useState } from 'react';
import type { CityId, ToolId, TradeOffer } from '../shared/protocol';
import { CITIES, ITEMS, LETTER, MUSEUM_EXHIBITS, QUEST_ITEMS, RANKS, TOOL_NAMES, item, rankFor, type Goal } from '../state/config';
import { goalMet, restoreBlocker, totalDiscovered, upgradeCost } from '../state/rules';
import { itemIcon, itemName } from '../state/labels';
import { chainUnavailableReason } from '../state/chainLoader';
import { PROFILES } from '../state/localAdapter';
import * as S from '../state/store';
import { ItemChip, Modal, Progress, ToolIcon } from './common';
import { ENDING_TITLE } from '../game/scenes/EndingScene';

const useSnap = () => S.useGame((s) => s.snapshot);
const usePending = () => S.useGame((s) => s.pending);

function Cost({ coins, materials }: { coins: number; materials: Record<number, number> }) {
  const p = useSnap();
  const ok = (have: number, need: number) => (have >= need ? 'ok' : 'short');
  return (
    <span className="cost">
      <span className={ok(p?.coins ?? 0, coins)}>🪙 {coins} <small>(have {p?.coins ?? 0})</small></span>
      {Object.entries(materials).map(([id, n]) => {
        const have = p?.inventory[Number(id)] ?? 0;
        return <span key={id} className={ok(have, n)}>{itemIcon(Number(id))} {n} {itemName(Number(id))} <small>(have {have})</small></span>;
      })}
    </span>
  );
}

// ---------------- Inventory & sell ----------------
export function InventoryPanel() {
  const p = useSnap(); const pending = usePending();
  const [sel, setSel] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [confirm, setConfirm] = useState(false);
  if (!p) return null;
  const owned = ITEMS.filter((i) => (p.inventory[i.id] ?? 0) > 0);
  const sellable = owned.filter((i) => !QUEST_ITEMS.has(i.id));
  const quest = owned.filter((i) => QUEST_ITEMS.has(i.id));
  const selDef = sel ? item(sel) : null;
  const have = sel ? p.inventory[sel] ?? 0 : 0;
  const q = Math.max(1, Math.min(have, Math.floor(qty) || 1));
  return (
    <Modal title="🎒 Bag & Reception Shop" wide>
      <p className="muted">Coins are internal game units — not KUB, no cash-out. Quest items are permanent and cannot be sold.</p>
      <div className="item-grid">
        {sellable.length === 0 && <p className="muted">Nothing to sell yet — go dig!</p>}
        {sellable.map((i) => <ItemChip key={i.id} id={i.id} count={p.inventory[i.id]} selected={sel === i.id} onClick={() => { setSel(i.id); setQty(1); setConfirm(false); }} />)}
      </div>
      {selDef && have > 0 && (
        <div className="sell-box">
          <b>{itemIcon(selDef.id)} {itemName(selDef.id)}</b> — {selDef.sellPrice} coins each
          <label>Qty <input type="number" min={1} max={have} value={qty} onChange={(e) => { setQty(Number(e.target.value)); setConfirm(false); }} /></label>
          <button type="button" className="btn small ghost" onClick={() => setQty(have)}>All ({have})</button>
          {!confirm ? (
            <button type="button" className="btn" disabled={!!pending} onClick={() => setConfirm(true)}>Sell for {q * (selDef.sellPrice ?? 0)} 🪙</button>
          ) : (
            <>
              <span className="warn-text">Sell {q} × {itemName(selDef.id)}?</span>
              <button type="button" className="btn" disabled={!!pending} onClick={async () => { if (await S.sell(selDef.id, q)) { setConfirm(false); setQty(1); } }}>Confirm</button>
              <button type="button" className="btn ghost" onClick={() => setConfirm(false)}>Cancel</button>
            </>
          )}
        </div>
      )}
      <h3>Quest items</h3>
      <div className="item-grid">{quest.length ? quest.map((i) => <ItemChip key={i.id} id={i.id} count={p.inventory[i.id]} />) : <p className="muted">None yet.</p>}</div>
    </Modal>
  );
}

// ---------------- Workshop ----------------
export function WorkshopPanel() {
  const p = useSnap(); const pending = usePending();
  if (!p) return null;
  return (
    <Modal title="🔨 Tool Workshop" wide>
      <p className="muted">Power = tier = damage per hit. Upgrades are sequential and consume coins + materials once.</p>
      <div className="tool-rows">
        {([0, 1, 2, 3] as ToolId[]).map((t) => {
          const lvl = p.toolLevels[t];
          const next = upgradeCost(lvl);
          const why = lvl < 1 ? (t === 1 ? 'Unlocks when Ayutthaya opens' : 'Unlocks in the tutorial') : !next ? 'Max tier reached' : null;
          const short = next && (p.coins < next.coins || Object.entries(next.materials).some(([id, n]) => (p.inventory[Number(id)] ?? 0) < n));
          return (
            <div key={t} className={`tool-row${lvl < 1 ? ' locked' : ''}`}>
              <ToolIcon tool={t} tier={Math.max(1, lvl)} size={64} dim={lvl < 1} />
              <div className="tool-info">
                <b>{TOOL_NAMES[t]}</b> {lvl ? `T${lvl} · power ${lvl}` : '🔒 locked'}
                {next && <div>Next: <b>T{next.tier} {next.name}</b> (power {next.power}) <Cost coins={next.coins} materials={next.materials} /></div>}
                {why && <div className="muted">{why}</div>}
              </div>
              {next && <ToolIcon tool={t} tier={next.tier} size={52} />}
              <button type="button" className="btn" disabled={!next || !!short || !!pending || lvl < 1} onClick={() => void S.upgrade(t)}>Upgrade</button>
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

// ---------------- Quests & city goals ----------------
function goalText(g: Goal): string {
  switch (g.kind) {
    case 'mine': return `Excavate ${g.count} tiles here`;
    case 'discover': return `Discover ${g.count} × ${itemIcon(g.itemId)} ${itemName(g.itemId)} here`;
    case 'tool': return `Own ${g.tools.map((t) => TOOL_NAMES[t]).join(' or ')} at T${g.tier}+`;
    case 'restore': return 'Restore the site';
  }
}

export function ProgressPanel({ focus }: { focus?: CityId }) {
  const p = useSnap(); const pending = usePending();
  if (!p) return null;
  const restored = (id: number) => ((p.achievementMasks[id - 1] ?? 0) & 8) !== 0;
  const quests = [
    { done: (p.inventory[LETTER] ?? 0) > 0, text: 'Dig the garden patch and find the mysterious letter' },
    ...CITIES.map((c) => ({ done: restored(c.id), text: `Restore ${c.name}${c.keyItem ? ` → ${itemIcon(c.keyItem)} ${itemName(c.keyItem)}` : ' → final exhibition'}` })),
  ];
  const cities = focus ? [...CITIES].sort((a, b) => (a.id === focus ? -1 : b.id === focus ? 1 : a.id - b.id)) : CITIES;
  return (
    <Modal title="📜 Quests & City Goals" wide>
      <ul className="quest-list">{quests.map((q) => <li key={q.text} className={q.done ? 'done' : ''}>{q.done ? '✔' : '○'} {q.text}</li>)}</ul>
      {p.finished && <p className="title-earned">🏆 Title earned: {ENDING_TITLE}</p>}
      <div className="city-goals">
        {cities.map((c) => {
          const locked = c.id > p.unlockedCity;
          const mask = p.achievementMasks[c.id - 1] ?? 0;
          const pct = [0, 1, 2, 3].filter((b) => mask & (1 << b)).length * 25;
          const block = restoreBlocker(p, c.id);
          return (
            <section key={c.id} className={`city-card${locked ? ' locked' : ''}${c.id === focus ? ' focus' : ''}`}>
              <h3>{c.name} <small>{locked ? '🔒 locked' : `${pct}%`}</small></h3>
              {c.goals.map((g, bit) => {
                const ok = (mask & (1 << bit)) !== 0;
                let val = 0; let max = 1;
                if (g.kind === 'mine') { val = p.mined[c.id - 1] ?? 0; max = g.count; }
                if (g.kind === 'discover') { val = p.discovered[c.id - 1]?.[g.itemId] ?? 0; max = g.count; }
                if (g.kind === 'tool') { val = Math.max(...g.tools.map((t) => p.toolLevels[t])); max = g.tier; }
                if (g.kind === 'restore') { val = ok ? 1 : 0; }
                return (
                  <div key={bit} className={`goal${ok ? ' done' : ''}`}>
                    <span>{ok ? '🏅' : '▫️'} {goalText(g)}</span>
                    {g.kind !== 'restore' ? <><Progress value={val} max={max} /><small>{Math.min(val, max)}/{max}</small></> : !ok && <Cost coins={g.coins} materials={g.materials} />}
                  </div>
                );
              })}
              {!locked && !restored(c.id) && (
                <div className="restore-row">
                  <button type="button" className="btn" disabled={!!block || !!pending} onClick={() => void S.restore(c.id)}>Restore {c.name}</button>
                  {block && <span className="muted">{block}</span>}
                </div>
              )}
              {!locked && !restored(c.id) && goalMet(p, c, c.goals[2]) === false && c.goals[2].kind === 'tool' && <p className="muted">Tip: upgrade at the Workshop.</p>}
            </section>
          );
        })}
      </div>
      <p className="muted">Each goal: +20 coins / +50 XP once. Restoring pays the city bonus, grants its quest item and unlocks the next city.</p>
    </Modal>
  );
}

// ---------------- Museum collection ----------------
export function CollectionPanel() {
  const p = useSnap();
  if (!p) return null;
  const found = MUSEUM_EXHIBITS.filter((id) => totalDiscovered(p, id) > 0).length;
  return (
    <Modal title="🦴 Museum Collection" wide>
      <p>Exhibits discovered: <b>{found}/{MUSEUM_EXHIBITS.length}</b> (optional — the story completes by restoring all three cities). The skeleton in the hall is decorative art.</p>
      <div className="exhibits">
        {MUSEUM_EXHIBITS.map((id) => {
          const n = totalDiscovered(p, id);
          return (
            <div key={id} className={`exhibit${n ? '' : ' unknown'}`}>
              <span className="exhibit-icon">{n ? itemIcon(id) : '❔'}</span>
              <b>{n ? itemName(id) : '???'}</b>
              <small>{n ? `Discovered ×${n}` : `${item(id).rarity} find`}</small>
            </div>
          );
        })}
      </div>
      <p className="muted">All artifacts are fictional digital collectibles inspired by heritage themes, not real antiquities.</p>
    </Modal>
  );
}

// ---------------- Ranking ----------------
export function RankingPanel() {
  const s = S.useGame((x) => x);
  const rows = s.mode === 'local'
    ? PROFILES.map((pr) => ({ who: `Explorer ${pr} (local)`, snap: pr === s.profile ? s.snapshot : S.localPlayer(pr) })).filter((r) => r.snap?.registered)
    : [{ who: s.account ?? 'you', snap: s.snapshot }];
  rows.sort((a, b) => (b.snap?.xp ?? 0) - (a.snap?.xp ?? 0));
  return (
    <Modal title="🏆 Explorer Ranking">
      <p className="muted">{s.mode === 'local' ? 'Local profiles saved on this device only — not a global leaderboard.' : 'Your confirmed on-chain XP. A global chain leaderboard is not part of this MVP.'}</p>
      <table className="rank-table">
        <thead><tr><th>#</th><th>Explorer</th><th>XP</th><th>Rank</th><th>Title</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={r.who}><td>{i + 1}</td><td>{r.who}</td><td>{r.snap?.xp ?? 0}</td><td>{rankFor(r.snap?.xp ?? 0)}</td><td>{r.snap?.finished ? ENDING_TITLE : '—'}</td></tr>)}</tbody>
      </table>
      <h3>Rank tiers</h3>
      <p className="ranks">{RANKS.map((r) => <span key={r.name}>{r.name} {r.min}+</span>)}</p>
    </Modal>
  );
}

// ---------------- Trade ----------------
const SHARE = 'RELIC-OFFER-';
const parseOfferId = (raw: string) => raw.trim().replace(new RegExp(`^${SHARE}`, 'i'), '');

export function TradePanel() {
  const s = S.useGame((x) => x); const p = s.snapshot; const pending = s.pending;
  const tradeable = ITEMS.filter((i) => !QUEST_ITEMS.has(i.id));
  const [give, setGive] = useState(tradeable[1]!.id); const [giveQty, setGiveQty] = useState(1);
  const [want, setWant] = useState(tradeable[3]!.id); const [wantQty, setWantQty] = useState(1);
  const [created, setCreated] = useState<string | null>(null);
  const [lookupId, setLookupId] = useState(''); const [offer, setOffer] = useState<TradeOffer | null>(null); const [lookErr, setLookErr] = useState('');
  const [, force] = useState(0);
  const local = s.mode === 'local';
  const list = S.listLocalTrades();
  useEffect(() => { setOffer(null); }, [s.profile, s.account]);
  if (!p) return null;
  const lookup = async () => {
    setLookErr(''); setOffer(null);
    try { setOffer(await S.getTrade(parseOfferId(lookupId))); } catch (e) { setLookErr(e instanceof Error ? e.message : String(e)); }
  };
  const me = s.account;
  return (
    <Modal title="🤝 Explorer Trading (escrow)" wide>
      {local
        ? <p className="banner-local">LOCAL SIMULATION — offers are stored in this browser. Create an offer as Explorer A, then switch to Explorer B in Settings to accept it. No blockchain involved.</p>
        : <p className="banner-chain">KUB Chain: items are escrowed by the contract. Share the offer ID with the second wallet.</p>}
      <div className="trade-cols">
        <section>
          <h3>Create offer</h3>
          <label>Give <select value={give} onChange={(e) => setGive(Number(e.target.value))}>{tradeable.map((i) => <option key={i.id} value={i.id}>{itemIcon(i.id)} {itemName(i.id)} (have {p.inventory[i.id] ?? 0})</option>)}</select></label>
          <label>Qty <input type="number" min={1} value={giveQty} onChange={(e) => setGiveQty(Number(e.target.value))} /></label>
          <label>Want <select value={want} onChange={(e) => setWant(Number(e.target.value))}>{tradeable.map((i) => <option key={i.id} value={i.id}>{itemIcon(i.id)} {itemName(i.id)}</option>)}</select></label>
          <label>Qty <input type="number" min={1} value={wantQty} onChange={(e) => setWantQty(Number(e.target.value))} /></label>
          <button type="button" className="btn" disabled={!!pending || give === want} onClick={async () => { const id = await S.createTrade(give, Math.floor(giveQty), want, Math.floor(wantQty)); if (id) { setCreated(id); force((n) => n + 1); } }}>
            Escrow & create offer
          </button>
          {give === want && <p className="muted">Pick two different items.</p>}
          {created && (
            <p className="share">Offer #{created} created. Share code: <code>{SHARE}{created}</code>{' '}
              <button type="button" className="btn small ghost" onClick={() => void navigator.clipboard?.writeText(`${SHARE}${created}`).then(() => S.toast('Share code copied', 'good'))}>Copy</button></p>
          )}
        </section>
        <section>
          <h3>Accept or cancel by offer ID</h3>
          <label>Offer ID or share code <input value={lookupId} onChange={(e) => setLookupId(e.target.value)} placeholder={`e.g. ${SHARE}1`} /></label>
          <button type="button" className="btn small" onClick={() => void lookup()} disabled={!lookupId.trim()}>Look up</button>
          {lookErr && <p className="warn-text">{lookErr}</p>}
          {offer && (
            <div className="offer-card">
              <div>#{offer.id} by {offer.maker} — <b>{offer.status}</b></div>
              <div>Gives {offer.giveQty} × {itemIcon(offer.giveItem)} {itemName(offer.giveItem)} for {offer.wantQty} × {itemIcon(offer.wantItem)} {itemName(offer.wantItem)}</div>
              {offer.status === 'open' && offer.maker.toLowerCase() !== me?.toLowerCase() && <button type="button" className="btn" disabled={!!pending} onClick={async () => { if (await S.acceptTrade(offer.id)) void lookup(); }}>Accept</button>}
              {offer.status === 'open' && offer.maker.toLowerCase() === me?.toLowerCase() && <button type="button" className="btn ghost" disabled={!!pending} onClick={async () => { if (await S.cancelTrade(offer.id)) void lookup(); }}>Cancel (return escrow)</button>}
            </div>
          )}
        </section>
      </div>
      {local && list && list.length > 0 && (
        <>
          <h3>Local offer book</h3>
          <table className="rank-table">
            <thead><tr><th>#</th><th>Maker</th><th>Gives</th><th>Wants</th><th>Status</th><th /></tr></thead>
            <tbody>{list.slice(0, 8).map((o) => (
              <tr key={o.id}><td>{o.id}</td><td>Explorer {o.makerProfile}</td><td>{o.giveQty} {itemIcon(o.giveItem)}</td><td>{o.wantQty} {itemIcon(o.wantItem)}</td><td>{o.status}</td>
                <td>{o.status === 'open' && (o.makerProfile === s.profile
                  ? <button type="button" className="btn small ghost" disabled={!!pending} onClick={async () => { await S.cancelTrade(o.id); force((n) => n + 1); }}>Cancel</button>
                  : <button type="button" className="btn small" disabled={!!pending} onClick={async () => { await S.acceptTrade(o.id); force((n) => n + 1); }}>Accept</button>)}</td></tr>
            ))}</tbody>
          </table>
        </>
      )}
    </Modal>
  );
}

// ---------------- Settings ----------------
export function SettingsPanel() {
  const s = S.useGame((x) => x);
  const [confirmText, setConfirmText] = useState('');
  const chainWhy = chainUnavailableReason();
  return (
    <Modal title="⚙️ Settings & Mode">
      <h3>Mode</h3>
      <div className="mode-pick">
        <button type="button" className={`btn${s.mode === 'local' ? ' active' : ' ghost'}`} onClick={() => void S.setMode('local')}>LOCAL DEMO</button>
        <button type="button" className={`btn${s.mode === 'chain' ? ' active' : ' ghost'}`} disabled={!!chainWhy} onClick={() => void S.setMode('chain')}>KUB Chain wallet</button>
      </div>
      <p className="muted">{chainWhy ? `KUB mode unavailable: ${chainWhy}` : 'KUB mode uses your browser wallet. Local and chain progress are completely separate.'}</p>
      {s.mode === 'local' && (
        <>
          <h3>Local explorer profile</h3>
          <div className="mode-pick">{PROFILES.map((pr) => <button key={pr} type="button" className={`btn${s.profile === pr ? ' active' : ' ghost'}`} onClick={() => void S.switchProfile(pr)}>Explorer {pr}</button>)}</div>
          <p className="muted">Two local profiles let you demo escrow trading offline (labelled simulation).</p>
          <h3>Reset local save</h3>
          <p className="muted">Deletes both local profiles and the local offer book. Type RESET to confirm.</p>
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="RESET" />
          <button type="button" className="btn danger" disabled={confirmText !== 'RESET'} onClick={() => { S.resetLocalSave(); setConfirmText(''); }}>Reset local save</button>
        </>
      )}
      <h3>About</h3>
      <p className="muted">Local mode uses ordinary pseudo-random drops. Any on-chain version uses predictable demo randomness — not fair or verifiable randomness, and no real-value prizes. Mining animations are not proven on-chain.</p>
    </Modal>
  );
}
