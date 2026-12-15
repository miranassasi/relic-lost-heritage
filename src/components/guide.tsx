import { CITIES, TOOL_NAMES, city as cityDef } from '../state/config';
import { FICTION_NOTE } from '../state/facts';
import { currentCity, describeGoal, nextStep } from '../state/guide';
import { itemIcon } from '../state/labels';
import { restoreBlocker } from '../state/rules';
import { closeFact, help, openPanel, performStep, useGame } from '../state/store';
import { Modal, Progress, ToolIcon } from './common';
import { ENDING_TITLE } from '../game/scenes/EndingScene';

/** Always-visible "what to do next" bar. */
export function ObjectiveBar() {
  const p = useGame((s) => s.snapshot); const at = useGame((s) => s.location);
  const panel = useGame((s) => s.panel); const dialog = useGame((s) => s.dialog);
  if (at.scene === 'boot' || panel || dialog) return null;
  const step = nextStep(p, at);
  return (
    <div className="objective" role="status">
      <div className="objective-label">👉 Next step</div>
      <div className="objective-title">{step.title}</div>
      <div className="objective-how">{step.how}</div>
      <div className="objective-actions">
        {step.actionLabel && step.action.kind !== 'none' && <button type="button" className="btn small" onClick={() => performStep(step.action)}>{step.actionLabel} ▸</button>}
        <button type="button" className="btn small ghost" onClick={() => openPanel('progress')}>All goals</button>
      </div>
    </div>
  );
}

/** Knowledge card shown on first discovery / first city visit. */
export function FactCard() {
  const f = useGame((s) => s.fact);
  if (!f) return null;
  return (
    <div className="modal-backdrop fact-backdrop">
      <section className="fact-card" role="dialog" aria-label={f.title}>
        <div className="fact-badge">📖 Did you know?</div>
        <div className="fact-icon">{f.icon}</div>
        <h2>{f.title}</h2>
        <p>{f.en}</p>
        <p className="fact-th" lang="th">{f.th}</p>
        <div className="fact-sources">Sources: {f.sources.map((s, i) => <span key={s.url}>{i > 0 && ' · '}<a href={s.url} target="_blank" rel="noreferrer">{s.label}</a></span>)}</div>
        <div className="fact-note">{FICTION_NOTE}</div>
        <button type="button" className="btn" autoFocus onClick={closeFact}>Got it ▸</button>
      </section>
    </div>
  );
}

const STEPS = [
  { icon: '🚶', title: 'Walk', text: <>Use <kbd>WASD</kbd>/arrow keys, or tap the ground. Tap a glowing spot (or press <kbd>E</kbd>) to use it.</> },
  { icon: '⛏️', title: 'Dig', text: <>Each tile shows a tool. Use <b>that tool</b> and click until the tile breaks.</> },
  { icon: '🔨', title: 'Upgrade', text: <>Sell finds for coins. Upgrade tools at the <b>Workshop</b>.</> },
  { icon: '🏛️', title: 'Restore', text: <>Finish <b>3 of 4</b> city goals, then press <b>Restore</b>.</> },
];

const TOOL_USE: Record<number, string> = { 0: 'Rock', 1: 'Deep rock', 2: 'Soil', 3: 'Fossil bed' };

export function HowToPanel() {
  return (
    <Modal title="How to play" wide>
      <p className="howto-goal">Dig up finds, upgrade your tools, and restore <b>3 cities</b>.</p>
      <ol className="howto-steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <span className="howto-num">{i + 1}</span>
            <span className="howto-icon" aria-hidden="true">{s.icon}</span>
            <div><b className="howto-title">{s.title}</b><p>{s.text}</p></div>
          </li>
        ))}
      </ol>
      <h3 className="howto-h">Match the tool to the tile</h3>
      <div className="howto-tools">
        {[0, 1, 2, 3].map((t) => (
          <div key={t}>
            <ToolIcon tool={t} tier={1} size={44} />
            <b>{TOOL_NAMES[t]}</b>
            <span className="howto-arrow">→ {TOOL_USE[t]}</span>
            <kbd>{t + 1}</kbd>
          </div>
        ))}
      </div>
      <p className="howto-tip">Not sure what to do? Follow the <b>👉 Next step</b> box in the top-left corner.</p>
      <button type="button" className="btn howto-start" onClick={() => { help.mark({ howTo: true }); openPanel(null); }}>Start exploring ▸</button>
    </Modal>
  );
}

/** Quests panel: next step first, then story route, then the current city in plain language. */
export function QuestsPanel() {
  const p = useGame((s) => s.snapshot); const at = useGame((s) => s.location); const pending = useGame((s) => s.pending);
  if (!p) return null;
  const step = nextStep(p, at);
  const cur = currentCity(p);
  const restoredC = (id: number) => ((p.achievementMasks[id - 1] ?? 0) & 8) !== 0;
  const route = [
    { label: 'Mysterious letter', done: p.tutorialDone, active: !p.tutorialDone, icon: '✉️' },
    ...CITIES.map((c) => ({ label: c.name, done: restoredC(c.id), active: cur?.id === c.id, icon: c.keyItem ? itemIcon(c.keyItem) : '🏛️' })),
  ];
  return (
    <Modal title="📜 Quests" wide>
      <section className="next-card">
        <div className="objective-label">👉 Next step</div>
        <h3>{step.title}</h3>
        <p>{step.how}</p>
        {step.actionLabel && step.action.kind !== 'none' && <button type="button" className="btn" disabled={!!pending} onClick={() => performStep(step.action)}>{step.actionLabel} ▸</button>}
      </section>

      <h3>Story route</h3>
      <ol className="route">
        {route.map((r) => <li key={r.label} className={r.done ? 'done' : r.active ? 'active' : 'locked'}><span>{r.done ? '✔' : r.active ? r.icon : '🔒'}</span>{r.label}</li>)}
      </ol>
      {p.finished && <p className="title-earned">🏆 Story complete — title earned: {ENDING_TITLE}</p>}

      {cur && (
        <section className="city-now">
          <h3>{cur.name} — goals <small>({[0, 1, 2, 3].filter((b) => (p.achievementMasks[cur.id - 1] ?? 0) & (1 << b)).length}/4 done · each gives +20 🪙 +50 XP)</small></h3>
          <ul className="goal-list">
            {cur.goals.map((g, bit) => {
              const done = ((p.achievementMasks[cur.id - 1] ?? 0) & (1 << bit)) !== 0;
              const d = describeGoal(p, cur, g);
              return (
                <li key={bit} className={done ? 'done' : ''}>
                  <span className="goal-check">{done ? '✅' : `${bit + 1}`}</span>
                  <div className="goal-text">
                    <b>{d.title}</b>
                    {!done && <small>How: {d.how}</small>}
                  </div>
                  {g.kind !== 'restore'
                    ? <span className="goal-progress"><Progress value={d.value} max={d.max} /> {Math.min(d.value, d.max)}/{d.max}</span>
                    : !done && <button type="button" className="btn small" disabled={!!restoreBlocker(p, cur.id) || !!pending} onClick={() => performStep({ kind: 'restore', city: cur.id })} title={restoreBlocker(p, cur.id) ?? ''}>Restore</button>}
                </li>
              );
            })}
          </ul>
          {restoreBlocker(p, cur.id) && <p className="muted">Restore: {restoreBlocker(p, cur.id)}</p>}
          <p className="muted">Reward for restoring: +{cur.reward} 🪙, +200 XP{cur.keyItem ? `, ${itemIcon(cur.keyItem)} quest item` : ''}{cur.id < 3 ? `, and ${cityDef((cur.id + 1) as 1 | 2 | 3).name} unlocks` : ', and the museum is complete'}.</p>
        </section>
      )}
    </Modal>
  );
}
