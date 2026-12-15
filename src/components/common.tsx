import type { ReactNode } from 'react';
import assets from '../config/assets.json';
import { item } from '../state/config';
import { RARITY_COLORS, itemIcon, itemName } from '../state/labels';
import { openPanel } from '../state/store';

/** One cell of the 5x4 tool sheet via CSS background-position (source image untouched). */
export function ToolIcon({ tool, tier, size = 44, dim = false }: { tool: number; tier: number; size?: number; dim?: boolean }) {
  const col = Math.max(0, Math.min(4, tier - 1));
  return (
    <span
      className={`tool-icon${dim ? ' dim' : ''}`}
      style={{
        width: size, height: size,
        backgroundImage: `url(${assets.toolSheet.path})`,
        backgroundSize: `${(1402 / 280) * 100}% ${(1122 / 280) * 100}%`,
        backgroundPosition: `${(col * 280 / (1402 - 280)) * 100}% ${(tool * 280 / (1122 - 280)) * 100}%`,
      }}
      aria-hidden
    />
  );
}

export function ItemChip({ id, count, onClick, selected }: { id: number; count?: number; onClick?: () => void; selected?: boolean }) {
  const def = item(id);
  return (
    <button type="button" className={`item-chip${selected ? ' selected' : ''}`} style={{ borderColor: RARITY_COLORS[def.rarity] }} onClick={onClick} disabled={!onClick} title={`${itemName(id)} (${def.rarity})`}>
      <span className="item-emoji">{itemIcon(id)}</span>
      <span className="item-name">{itemName(id)}</span>
      {count !== undefined && <span className="item-count">×{count}</span>}
      <span className="item-rarity" style={{ color: RARITY_COLORS[def.rarity] }}>{def.rarity}</span>
    </button>
  );
}

export function Modal({ title, children, wide }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) openPanel(null); }}>
      <section className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="btn ghost" onClick={() => openPanel(null)} aria-label="Close">✕</button>
        </header>
        <div className="modal-body">{children}</div>
      </section>
    </div>
  );
}

export function Progress({ value, max }: { value: number; max: number }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return <span className="progress"><span style={{ width: `${pct}%` }} /></span>;
}
