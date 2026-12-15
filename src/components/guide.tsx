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
  { icon: '🚶', title: 'Explore', text: 'Walk with WASD or arrow keys. Walk up to a glowing spot and press E — or just click it.', th: 'เดินด้วย WASD/ลูกศร เดินไปที่จุดเรืองแสงแล้วกด E หรือคลิก' },
  { icon: '⛏️', title: 'Dig', text: 'Open a fenced dig site. Each tile shows the tool it needs. Pick that tool (keys 1–4) and click until the tile breaks — you get one find per tile.', th: 'แต่ละช่องบอกเครื่องมือที่ต้องใช้ เลือกให้ตรง (ปุ่ม 1–4) แล้วคลิกจนแตก ได้ของ 1 ชิ้นต่อช่อง' },
  { icon: '🔨', title: 'Upgrade', text: 'Higher tier = more damage per hit and opens harder tiles. Sell spare finds for coins, then upgrade at the Workshop.', th: 'Tier สูงขึ้น = ขุดแรงขึ้นและขุดช่องที่ยากได้ ขายของได้เหรียญ แล้วไปอัปเกรดที่ Workshop' },
  { icon: '🏛️', title: 'Restore', text: 'Each city has 4 goals. Finish 3, then Restore the city to unlock the next one. Restore all 3 to bring the museum back to life!', th: 'แต่ละเมืองมี 4 เป้าหมาย ทำ 3 ข้อแล้วกด Restore เพื่อปลดล็อกเมืองถัดไป ครบ 3 เมือง = จบเรื่อง' },
];

export function HowToPanel() {
  return (
    <Modal title="❓ How to play RELIC" wide>
      <p className="howto-intro">You are an explorer helping a forgotten museum. Dig up finds, upgrade your tools and restore three excavation sites. <span lang="th">คุณคือนักสำรวจที่ช่วยฟื้นฟูพิพิธภัณฑ์ที่ถูกลืม</span></p>
      <ol className="howto-steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <span className="howto-num">{i + 1}</span>
            <span className="howto-icon">{s.icon}</span>
            <div><b>{s.title}</b><p>{s.text}</p><p className="muted" lang="th">{s.th}</p></div>
          </li>
        ))}
      </ol>
      <h3>Tools</h3>
      <div className="howto-tools">
        {[2, 0, 3, 1].map((t) => (
          <div key={t}><ToolIcon tool={t} tier={1} size={48} /><b>{t + 1} · {TOOL_NAMES[t]}</b>
            <small>{({ 2: 'Soil', 0: 'Rock', 3: 'Fossil beds', 1: 'Deep rock & crystal' } as Record<number, string>)[t]}</small></div>
        ))}
      </div>
      <p className="muted">Tip: the <b>👉 Next step</b> box at the top-left always tells you what to do. Every find you dig up for the first time may teach you a real-world fact 📖.</p>
      <button type="button" className="btn" onClick={() => { help.mark({ howTo: true }); openPanel(null); }}>Start exploring ▸</button>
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
