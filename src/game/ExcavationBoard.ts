/**
 * Shared 4x4 excavation overlay. Visual HP/hits live here; rewards come ONLY from the adapter via the store.
 * Each depleted tile is queued once (unique board key); nothing is rewarded for partial or wrong-tool hits.
 */
import Phaser from 'phaser';
import type { CityId, TileId } from '../shared/protocol';
import { TOOL_NAMES, city as cityDef, tile as tileDef, TILE_NAMES } from '../state/config';
import { generateBoard } from '../state/board';
import { tileBlocker } from '../state/rules';
import { itemIcon, itemName } from '../state/labels';
import { discardQueue, flushQueue, inputBlocked, isClaimed, queueTile, store } from '../state/store';
import { sfx, type SfxKey } from './audio';
import { H, W } from './layout';
import { C, button, text, toolFrame } from './ui';

const SIZE = 150; const GAP = 12; const COLS = 4;
const GRID = COLS * SIZE + (COLS - 1) * GAP;
const X0 = W / 2 - GRID / 2 + SIZE / 2; const Y0 = 215 + SIZE / 2;

const TILE_STYLE: Record<string, { fill: number; dot: number; glyph?: string }> = {
  soft_soil: { fill: 0xa8743f, dot: 0x7a5129 }, hard_soil: { fill: 0x7a5129, dot: 0x553620 },
  small_rock: { fill: 0x9a948a, dot: 0x6c665d }, hard_rock: { fill: 0x6c665d, dot: 0x45413b },
  fossil_bed: { fill: 0xc9a36a, dot: 0x9c7a46, glyph: '🦴' }, ancient_fossil_bed: { fill: 0xd6b25a, dot: 0xa07f2e, glyph: '🏺' },
  deep_rock: { fill: 0x4c5868, dot: 0x323b47 }, crystal_deposit: { fill: 0x5d4a86, dot: 0x3f3160, glyph: '💎' },
};

interface BoardTile { key: string; tile: TileId; hp: number; max: number; done: boolean; root: Phaser.GameObjects.Container; bar: Phaser.GameObjects.Rectangle; hpText: Phaser.GameObjects.Text; lock: Phaser.GameObjects.Container }

let boardGen = 0;

/** Dig sound per tool id (0 Pickaxe, 1 Drill, 2 Shovel, 3 Brush). */
const DIG_SFX: SfxKey[] = ['dig_pickaxe', 'dig_drill', 'dig_shovel', 'dig_brush'];

export class ExcavationBoard extends Phaser.GameObjects.Container {
  private tiles: BoardTile[] = [];
  private hint: Phaser.GameObjects.Text;
  private status: Phaser.GameObjects.Text;
  private grid: Phaser.GameObjects.Container;
  private submitBtn: Phaser.GameObjects.Container;
  private unsub: () => void;
  private lastSeq = store.get().lastFind?.seq ?? 0;

  constructor(scene: Phaser.Scene, private cityId: CityId, siteName: string, private onLeave: () => void) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(100);
    const dim = scene.add.rectangle(0, 0, W, H, 0x000000, 0.6).setOrigin(0).setInteractive();
    const panel = scene.add.rectangle(W / 2, 520, GRID + 120, 900, C.parchment).setStrokeStyle(8, C.wood);
    const title = text(scene, W / 2, 95, `${siteName} — ${cityDef(cityId).name}`, 32).setOrigin(0.5, 0);
    const sub = text(scene, W / 2, 140, 'Pick the matching tool (1–4). Tool tier = damage per hit.', 18, '#6b4a2b').setOrigin(0.5, 0);
    this.grid = scene.add.container(0, 0);
    this.hint = text(scene, W / 2, 880, '', 20, '#8a2b10', { align: 'center' }).setOrigin(0.5);
    this.status = text(scene, W / 2, 175, '', 18, '#2b1d12').setOrigin(0.5, 0);
    const newBtn = button(scene, W / 2 - 250, 935, '↻ New board', () => this.regenerate(), 220, 50, C.green);
    this.submitBtn = button(scene, W / 2, 935, 'Submit tiles', () => void flushQueue(), 220, 50, C.gold);
    const leave = button(scene, W / 2 + 250, 935, 'Leave site', () => void this.leave(), 220, 50);
    this.add([dim, panel, title, sub, this.grid, this.hint, this.status, newBtn, this.submitBtn, leave]);
    this.regenerate();
    this.unsub = store.subscribe(() => this.sync());
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.unsub());
    this.sync();
  }

  private async leave() {
    await flushQueue();
    const q = store.get().queue;
    if (q?.tiles.length) { this.hint.setText('Submit or discard pending tiles first (see the error bar).'); return; }
    this.onLeave();
  }

  private regenerate() {
    const p = store.get().snapshot; if (!p) return;
    boardGen += 1;
    const gen = `${Date.now().toString(36)}-${boardGen}`;
    this.grid.removeAll(true);
    this.tiles = generateBoard(p, this.cityId, Math.random).map((t, i) => this.makeTile(`${gen}-${i}`, t, i));
    this.hint.setText('');
    this.sync();
  }

  private makeTile(key: string, t: TileId, i: number): BoardTile {
    const s = this.scene; const def = tileDef(t); const style = TILE_STYLE[def.key]!;
    const x = X0 + (i % COLS) * (SIZE + GAP); const y = Y0 + Math.floor(i / COLS) * (SIZE + GAP);
    const root = s.add.container(x, y);
    const base = s.add.rectangle(0, 0, SIZE, SIZE, style.fill).setStrokeStyle(4, C.wood);
    root.add(base);
    for (let k = 0; k < 9; k++) root.add(s.add.circle(-60 + ((k * 37) % 120), -40 + ((k * 53) % 90), 4 + (k % 3) * 2, style.dot));
    if (style.glyph) root.add(text(s, 0, -8, style.glyph, 40).setOrigin(0.5).setAlpha(0.55));
    root.add(text(s, 0, -66, TILE_NAMES[def.key] ?? def.key, 15, C.cream, { backgroundColor: '#2b1d12aa', padding: { x: 4, y: 1 } }).setOrigin(0.5, 0));
    root.add(s.add.image(-46, 44, 'tools', toolFrame(def.tool, def.minTier)).setDisplaySize(46, 46));
    root.add(text(s, -20, 44, `T${def.minTier}+`, 16, C.cream, { backgroundColor: '#2b1d12aa', padding: { x: 3, y: 0 } }).setOrigin(0, 0.5));
    const max = def.hp;
    root.add(s.add.rectangle(0, 68, SIZE - 16, 8, 0x2b1d12).setOrigin(0.5));
    const bar = s.add.rectangle(-(SIZE - 16) / 2, 68, SIZE - 16, 8, 0x7fc24a).setOrigin(0, 0.5);
    const hpText = text(s, 56, 44, `${max}`, 16, C.cream, { backgroundColor: '#2b1d12aa', padding: { x: 3, y: 0 } }).setOrigin(0.5);
    const lock = s.add.container(0, 0, [s.add.rectangle(0, 0, SIZE, SIZE, 0x000000, 0.45), text(s, 0, -4, '🔒', 30).setOrigin(0.5)]);
    root.add([bar, hpText, lock]);
    base.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.hit(bt));
    this.grid.add(root);
    const bt: BoardTile = { key, tile: t, hp: max, max, done: false, root, bar, hpText, lock };
    return bt;
  }

  private hit(bt: BoardTile) {
    if (inputBlocked() || bt.done) return;
    const st = store.get(); const p = st.snapshot; if (!p) return;
    const def = tileDef(bt.tile);
    const block = tileBlocker(p, this.cityId, bt.tile);
    if (block) { this.hint.setText(`${TILE_NAMES[def.key]}: ${block}`); sfx('wrong_tool'); return; }
    if (st.selectedTool !== def.tool) {
      this.hint.setText(`Wrong tool! ${TILE_NAMES[def.key]} needs the ${TOOL_NAMES[def.tool]} (press ${def.tool + 1}).`);
      this.scene.tweens.add({ targets: bt.root, angle: 3, yoyo: true, duration: 60, repeat: 1 });
      sfx('wrong_tool');
      return;
    }
    if (st.queue && st.queue.tiles.length >= 8) { this.hint.setText('Batch full — submit tiles first.'); return; }
    const power = p.toolLevels[def.tool];
    bt.hp = Math.max(0, bt.hp - power);
    this.hint.setText('');
    this.swing(bt, def.tool, power);
    sfx(DIG_SFX[def.tool] ?? 'dig_shovel');
    if (bt.hp > 0) { this.drawHp(bt); return; }
    bt.done = true; this.drawHp(bt);
    sfx('tile_break', { volume: 0.9 });
    if (!isClaimed(bt.key)) queueTile(this.cityId, bt.key, bt.tile);
    this.drawDone(bt);
    this.sync();
  }

  private swing(bt: BoardTile, tool: number, power: number) {
    const s = this.scene; const lvl = store.get().snapshot?.toolLevels[tool] ?? 1;
    const icon = s.add.image(bt.root.x + 40, bt.root.y - 40, 'tools', toolFrame(tool, lvl)).setDisplaySize(80, 80).setAngle(30);
    this.add(icon);
    s.tweens.add({ targets: icon, angle: -40, alpha: 0, duration: 240, onComplete: () => icon.destroy() });
    s.tweens.add({ targets: bt.root, x: bt.root.x + 5, yoyo: true, duration: 45, repeat: 1 });
    const dmg = text(s, bt.root.x, bt.root.y - 20, `-${power}`, 30, '#fff3c4', { stroke: '#2b1d12', strokeThickness: 5 }).setOrigin(0.5);
    this.add(dmg);
    s.tweens.add({ targets: dmg, y: dmg.y - 60, alpha: 0, duration: 650, onComplete: () => dmg.destroy() });
    for (let k = 0; k < 6; k++) {
      const chip = s.add.circle(bt.root.x, bt.root.y, 4, 0x5a3a1e); this.add(chip);
      s.tweens.add({ targets: chip, x: chip.x + (Math.random() - 0.5) * 120, y: chip.y + (Math.random() - 0.2) * 90, alpha: 0, duration: 450, onComplete: () => chip.destroy() });
    }
  }

  private drawHp(bt: BoardTile) {
    bt.bar.setSize((SIZE - 16) * (bt.hp / bt.max), 8);
    bt.hpText.setText(`${bt.hp}`);
  }

  private drawDone(bt: BoardTile) {
    const s = this.scene;
    bt.root.add(s.add.rectangle(0, 0, SIZE, SIZE, 0x2b1d12, 0.82));
    bt.root.add(text(s, 0, 0, '⛏', 34).setOrigin(0.5).setName('mark'));
  }

  /** Re-render lock overlays, batch status and reward popups from store state. */
  private sync() {
    const st = store.get(); const p = st.snapshot; if (!p || !this.scene) return;
    for (const bt of this.tiles) bt.lock.setVisible(!bt.done && tileBlocker(p, this.cityId, bt.tile) !== null);
    const q = st.queue?.tiles.length ?? 0;
    const left = this.tiles.filter((b) => !b.done && tileBlocker(p, this.cityId, b.tile) === null).length;
    const chain = st.mode === 'chain';
    this.status.setText(`${chain ? `Pending batch: ${q}/8 (not yet rewarded) · ` : ''}${st.pending ? `⏳ ${st.pending} · ` : ''}Mineable tiles left: ${left}${left === 0 ? ' — dig a new board!' : ''}`);
    this.submitBtn.setVisible(chain);
    this.submitBtn.setAlpha(q ? 1 : 0.5);
    const f = st.lastFind;
    if (f && f.seq !== this.lastSeq) {
      this.lastSeq = f.seq;
      if (f.items.length) sfx('find', { volume: 0.7, vary: false });
      const mine = this.tiles.filter((b) => f.keys.includes(b.key));
      const anchor = mine.length === 1 ? mine[0]!.root : null;
      f.items.forEach((it, i) => {
        const x = anchor ? anchor.x : W / 2; const y = (anchor ? anchor.y : 520) - i * 46;
        const pop = text(this.scene, x, y, `${itemIcon(it.itemId)} ${itemName(it.itemId)}${it.qty > 1 ? ` ×${it.qty}` : ''}`, 22, C.cream, { backgroundColor: '#2b1d12ee', padding: { x: 8, y: 4 } }).setOrigin(0.5);
        this.add(pop);
        this.scene.tweens.add({ targets: pop, y: y - 70, alpha: { from: 1, to: 0 }, delay: 700, duration: 900, onComplete: () => pop.destroy() });
      });
      for (const b of mine) (b.root.getByName('mark') as Phaser.GameObjects.Text | null)?.setText(itemIcon(f.items[0]?.itemId ?? 1));
    }
    if (st.error && st.queue?.tiles.length) this.hint.setText('Excavation failed — use Retry or Discard in the error bar.');
  }

  static discard() { discardQueue(); }
}
