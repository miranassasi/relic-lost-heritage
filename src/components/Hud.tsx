import { useEffect } from 'react';
import type { ToolId } from '../shared/protocol';
import { TOOL_NAMES, city as cityDef, rankFor, tile as tileDef } from '../state/config';
import { closeDialog, discardQueue, dismissError, openPanel, selectTool, showDialog, store, travel, useGame, type PanelId } from '../state/store';
import { toggleMute, useAudioPrefs } from '../game/audio';
import { ToolIcon } from './common';
import { CollectionPanel, InventoryPanel, RankingPanel, SettingsPanel, TradePanel, WorkshopPanel } from './panels';
import { FactCard, HowToPanel, ObjectiveBar, QuestsPanel } from './guide';

const NAV: { id: PanelId; label: string; icon: string }[] = [
  { id: 'inventory', label: 'Bag & Sell', icon: '🎒' }, { id: 'workshop', label: 'Workshop', icon: '🔨' },
  { id: 'progress', label: 'Quests', icon: '📜' }, { id: 'collection', label: 'Collection', icon: '🦴' },
  { id: 'trade', label: 'Trade', icon: '🤝' }, { id: 'ranking', label: 'Ranking', icon: '🏆' }, { id: 'settings', label: 'Settings', icon: '⚙️' }, { id: 'help', label: 'How to play', icon: '❓' },
];
const HOTBAR: ToolId[] = [0, 1, 2, 3];

export function TopBar() {
  const s = useGame((x) => x);
  const p = s.snapshot;
  const where = s.location.scene === 'city' && s.location.city ? cityDef(s.location.city).name
    : ({ boot: 'Loading', museum: 'Museum', tutorial: 'Tutorial Patch', worldmap: 'World Map', city: 'City', ending: 'Finale' } as const)[s.location.scene];
  const audio = useAudioPrefs();
  const short = (a: string) => (a.startsWith('0x') ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);
  return (
    <header className="topbar">
      <div className="brand">RELIC<small>The Lost Heritage</small></div>
      <div className={`mode-badge ${s.mode}`} title={s.mode === 'local' ? 'Local demo: saved in this browser only, no blockchain' : 'Connected to KUB Chain'}>
        {s.mode === 'local' ? `LOCAL DEMO · Explorer ${s.profile}` : `KUB · ${s.account ? short(s.account) : 'not connected'}${s.chainId ? ` · chain ${s.chainId}` : ''}`}
      </div>
      <div className="stats">
        <span title="Coins (internal game units, not KUB)">🪙 {p?.coins ?? '—'}</span>
        <span title="Explorer XP">⭐ {p?.xp ?? '—'} XP · {rankFor(p?.xp ?? 0)}</span>
        <span>📍 {where}</span>
      </div>
      <nav className="nav">
        <button type="button" className="btn small" onClick={toggleMute} aria-pressed={audio.muted} title={audio.muted ? 'Sound off. Click to turn on' : 'Sound on. Click to mute'}>{audio.muted ? '🔇' : '🔊'}</button>
        {s.location.scene !== 'museum' && <button type="button" className="btn small" onClick={() => void travel({ scene: 'museum' })}>🏛 Museum</button>}
        {p?.tutorialDone && s.location.scene !== 'worldmap' && <button type="button" className="btn small" onClick={() => void travel({ scene: 'worldmap' })}>🗺 Map</button>}
        {NAV.map((n) => (
          <button key={n.id} type="button" className="btn small" onClick={() => openPanel(n.id, s.location.city)} disabled={!p?.registered && n.id !== 'settings' && n.id !== 'help'}>
            <span aria-hidden>{n.icon}</span> <span className="nav-label">{n.label}</span>
          </button>
        ))}
      </nav>
    </header>
  );
}

export function Hotbar() {
  const p = useGame((s) => s.snapshot); const sel = useGame((s) => s.selectedTool);
  const pending = useGame((s) => s.pending); const lastTx = useGame((s) => s.lastTx); const explorer = useGame((s) => s.explorerUrl);
  const queue = useGame((s) => s.queue);
  return (
    <footer className="hotbar">
      {HOTBAR.map((t) => {
        const lvl = p?.toolLevels[t] ?? 0;
        return (
          <button key={t} type="button" className={`tool-slot${sel === t ? ' active' : ''}${lvl < 1 ? ' locked' : ''}`} onClick={() => lvl > 0 && selectTool(t)} disabled={lvl < 1}
            title={lvl < 1 ? `${TOOL_NAMES[t]} — locked` : `${TOOL_NAMES[t]} T${lvl} — power ${lvl}`}>
            <kbd>{t + 1}</kbd>
            <ToolIcon tool={t} tier={Math.max(1, lvl)} dim={lvl < 1} />
            <span className="tool-label">{TOOL_NAMES[t]}<br /><b>{lvl < 1 ? '🔒 locked' : `T${lvl} · power ${lvl}`}</b></span>
          </button>
        );
      })}
      <div className="hotbar-status">
        {pending ? <span className="pending">⏳ {pending}</span> : queue?.tiles.length ? <span>Pending tiles: {queue.tiles.length}/8 ({queue.tiles.map((q) => tileDef(q.tile).key.split('_')[0]).join(', ')})</span> : <span className="muted">Tool tier = damage per hit. Match the tool shown on each tile.</span>}
        {lastTx && explorer && <a href={`${explorer.replace(/\/$/, '')}/tx/${lastTx}`} target="_blank" rel="noreferrer">Last tx ↗</a>}
      </div>
    </footer>
  );
}

export function Overlays() {
  const toasts = useGame((s) => s.toasts); const error = useGame((s) => s.error); const dialog = useGame((s) => s.dialog);
  const panel = useGame((s) => s.panel);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const st = store.get();
      if (st.fact && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); document.querySelector<HTMLButtonElement>('.fact-card .btn')?.click(); return; }
      if (st.dialog && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); document.querySelector<HTMLButtonElement>('.dialog .btn')?.click(); return; }
      if (e.key === 'Escape' && st.panel) { openPanel(null); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= 4 && (st.snapshot?.toolLevels[n - 1] ?? 0) > 0) selectTool((n - 1) as ToolId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <>
      <div className="toasts" aria-live="polite">{toasts.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}</div>
      {error && (
        <div className="error-bar" role="alert">
          <span>⚠ {error.message}</span>
          {error.retry && <button type="button" className="btn small" onClick={() => { dismissError(); error.retry!(); }}>Retry</button>}
          {error.discard && <button type="button" className="btn small ghost" onClick={() => discardQueue()}>Discard tiles</button>}
          <button type="button" className="btn small ghost" onClick={dismissError}>Dismiss</button>
        </div>
      )}
      <ObjectiveBar />
      {dialog && <DialogBox />}
      <FactCard />
      {panel === 'inventory' && <InventoryPanel />}
      {panel === 'workshop' && <WorkshopPanel />}
      {panel === 'progress' && <QuestsPanel />}
      {panel === 'help' && <HowToPanel />}
      {panel === 'collection' && <CollectionPanel />}
      {panel === 'ranking' && <RankingPanel />}
      {panel === 'trade' && <TradePanel />}
      {panel === 'settings' && <SettingsPanel />}
    </>
  );
}

function DialogBox() {
  const d = useGame((s) => s.dialog)!;
  const [first, ...rest] = d.lines;
  return (
    <div className="dialog" role="dialog" aria-label={d.speaker}>
      <div className="dialog-speaker">{d.speaker}</div>
      <p>{first}</p>
      <button type="button" className="btn" onClick={() => (rest.length ? showDialog({ ...d, lines: rest }) : closeDialog())}>
        {rest.length ? 'Next ▸' : 'OK ▸'}
      </button>
    </div>
  );
}
