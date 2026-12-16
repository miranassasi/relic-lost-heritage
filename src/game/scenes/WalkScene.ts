/** Base for map scenes: art background, placeholder explorer (WASD/arrows), E to interact, clickable hotspots. */
import Phaser from 'phaser';
import { inputBlocked, store } from '../../state/store';
import { sfx } from '../audio';
import { H, W, px, type Rect } from '../layout';
import { C, EXPLORER, FONT, idleFrame, text, type Facing } from '../ui';

export interface Hotspot { id: string; label: string; rect: Rect; action: () => void; hint?: () => string | null }

const SPEED = 280;
const REACH = 90;
/** Camera tracking: zoomed follow with smoothing and a look-ahead in the walking direction. */
const ZOOM = 1.7;
const FOLLOW_LERP = 0.035; // lower = slower, floatier follow
const LOOK_AHEAD = { x: 110, y: 70 };
const LOOK_LERP = 0.015;

interface Pinned { obj: Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.ScrollFactor; x: number; y: number }

export abstract class WalkScene extends Phaser.Scene {
  protected player!: Phaser.GameObjects.Sprite;
  private facing: Facing = 'up';
  protected hotspots: Hotspot[] = [];
  private walk: Rect[] = [];
  private block: Rect[] = [];
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd' | 'e', Phaser.Input.Keyboard.Key>;
  private prompt!: Phaser.GameObjects.Text;
  private highlight!: Phaser.GameObjects.Graphics;
  private hovered: Hotspot | null = null;
  private near: Hotspot | null = null;
  private unsubs: (() => void)[] = [];
  private pinned: Pinned[] = [];
  private tracking = false;
  /** Tap/click-to-walk destination (touch play). */
  private target: { x: number; y: number } | null = null;
  private touch = false;

  protected setupWorld(bgKey: string, spawn: readonly [number, number], walk: Rect[], block: Rect[]) {
    this.add.image(0, 0, bgKey).setOrigin(0).setDisplaySize(W, H);
    this.walk = walk; this.block = block; this.hotspots = []; this.pinned = []; this.tracking = false;
    this.highlight = this.add.graphics().setDepth(5);
    this.facing = 'up';
    this.player = this.add.sprite(spawn[0] * W, spawn[1] * H, 'explorer', idleFrame('up'))
      .setScale(EXPLORER.scale).setOrigin(0.5, 1 - EXPLORER.baselinePad / EXPLORER.frameH).setDepth(10);
    // Footsteps land on walk-cycle frames 1 and 3 (4 steps/s at 8 fps), alternating two variants.
    let stepLeft = false;
    this.player.on(Phaser.Animations.Events.ANIMATION_UPDATE, (_a: Phaser.Animations.Animation, f: Phaser.Animations.AnimationFrame) => {
      if (f.index !== 1 && f.index !== 3) return;
      stepLeft = !stepLeft;
      sfx(stepLeft ? 'footstep_a' : 'footstep_b', { volume: 0.4 });
    });
    this.prompt = text(this, 0, 0, '', 20, C.cream, { backgroundColor: '#2b1d12cc', padding: { x: 8, y: 4 } }).setOrigin(0.5, 1).setDepth(30).setVisible(false);
    this.target = null;
    this.touch = this.sys.game.device.input.touch;
    // Tap or click on open ground to walk there; taps on hotspots are handled by their zones.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length || inputBlocked() || !this.canTrack()) return;
      this.target = { x: p.worldX, y: p.worldY };
    });
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys({ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT', w: 'W', a: 'A', s: 'S', d: 'D', e: 'E' }, false) as typeof this.keys;
    this.keys.e.on('down', () => { if (!inputBlocked() && this.near) this.near.action(); });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { this.unsubs.forEach((u) => u()); this.unsubs = []; kb.removeAllKeys(false); });
    // Establishing shot of the whole map, then glide in and start tracking the explorer.
    const cam = this.cameras.main;
    cam.setBounds(0, 0, W, H).setZoom(1).centerOn(W / 2, H / 2).setRoundPixels(false);
    this.time.delayedCall(700, () => this.startTracking(2400));
  }

  /** Smoothly zoom in and follow the explorer. */
  protected startTracking(ms = 500) {
    if (!this.canTrack()) return;
    const cam = this.cameras.main;
    cam.startFollow(this.player, false, FOLLOW_LERP, FOLLOW_LERP);
    cam.zoomTo(ZOOM, ms, 'Sine.easeInOut');
    this.tracking = true;
  }

  /** Subclasses veto tracking while a full-screen overlay is open. */
  protected canTrack() { return true; }

  /** Full-map view for overlays (e.g. the excavation board): instant so pointer hits stay exact. */
  protected stopTracking() {
    const cam = this.cameras.main;
    this.tracking = false;
    cam.stopFollow(); cam.zoomEffect.reset(); cam.setZoom(1).setScroll(0, 0); cam.followOffset.set(0, 0);
  }

  /** Keep an object fixed on screen at (x, y) in 1536x1024 screen space, independent of zoom/scroll. */
  protected pin<T extends Pinned['obj']>(obj: T, x: number, y: number): T {
    obj.setScrollFactor(0);
    this.pinned.push({ obj, x, y });
    this.placePinned();
    return obj;
  }

  private placePinned() {
    const z = this.cameras.main.zoom; const cx = W / 2; const cy = H / 2;
    for (const p of this.pinned) {
      p.obj.setPosition(cx + (p.x - cx) / z, cy + (p.y - cy) / z);
      (p.obj as unknown as Phaser.GameObjects.Components.Transform).setScale(1 / z);
    }
  }

  /** Subscribe to the store for the lifetime of this scene. */
  protected watch(fn: () => void) { this.unsubs.push(store.subscribe(fn)); }

  protected addHotspot(h: Hotspot) {
    this.hotspots.push(h);
    const r = px(h.rect);
    const marker = this.add.circle(r.x + r.w / 2, r.y + r.h / 2, 7, C.gold).setStrokeStyle(2, C.wood).setDepth(6).setAlpha(0.9);
    this.tweens.add({ targets: marker, scale: 1.5, alpha: 0.4, yoyo: true, repeat: -1, duration: 900 });
    this.add.zone(r.x, r.y, r.w, r.h).setOrigin(0).setInteractive({ useHandCursor: true })
      .on('pointerover', () => { this.hovered = h; })
      .on('pointerout', () => { if (this.hovered === h) this.hovered = null; })
      .on('pointerdown', () => { if (!inputBlocked()) h.action(); });
  }

  private canStand(x: number, y: number) {
    const inside = (r: Rect) => { const p = px(r); return x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h; };
    return this.walk.some(inside) && !this.block.some(inside);
  }

  private distTo(h: Hotspot) {
    const r = px(h.rect);
    const dx = Math.max(r.x - this.player.x, 0, this.player.x - (r.x + r.w));
    const dy = Math.max(r.y - this.player.y, 0, this.player.y - (r.y + r.h));
    return Math.hypot(dx, dy);
  }

  update(_t: number, dt: number) {
    if (!this.player) return;
    const k = this.keys;
    const free = !inputBlocked();
    let vx = free ? (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0) : 0;
    let vy = free ? (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0) : 0;
    if (vx || vy || !free) this.target = null;
    else if (this.target) {
      const dx = this.target.x - this.player.x; const dy = this.target.y - this.player.y; const d = Math.hypot(dx, dy);
      if (d < 8) this.target = null; else { vx = dx / d; vy = dy / d; }
    }
    if (!vx && !vy) {
      if (this.player.anims.isPlaying) this.player.anims.stop();
      this.player.setFrame(idleFrame(this.facing));
    } else {
      this.facing = Math.abs(vx) >= Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down';
      this.player.anims.play(`walk-${this.facing}`, true);
      const n = Math.hypot(vx, vy); const step = (SPEED * dt) / 1000;
      const nx = this.player.x + (vx / n) * step; const ny = this.player.y + (vy / n) * step;
      const ox = this.player.x; const oy = this.player.y;
      if (this.canStand(nx, this.player.y)) this.player.x = nx;
      if (this.canStand(this.player.x, ny)) this.player.y = ny;
      if (this.target && this.player.x === ox && this.player.y === oy) this.target = null; // blocked: stop
      this.player.setDepth(10 + this.player.y / H);
    }
    if (this.tracking) {
      const off = this.cameras.main.followOffset;
      off.x += (-vx * LOOK_AHEAD.x - off.x) * LOOK_LERP;
      off.y += (-vy * LOOK_AHEAD.y - off.y) * LOOK_LERP;
    }
    this.placePinned();
    let best: Hotspot | null = null; let bd = REACH;
    for (const h of this.hotspots) { const d = this.distTo(h); if (d < bd) { bd = d; best = h; } }
    this.near = best;
    const focus = this.hovered ?? this.near;
    this.highlight.clear();
    if (focus) {
      const r = px(focus.rect);
      this.highlight.fillStyle(C.gold, 0.14).fillRect(r.x, r.y, r.w, r.h).lineStyle(3, C.gold, 0.9).strokeRect(r.x, r.y, r.w, r.h);
      const hint = focus.hint?.();
      this.prompt.setText(`${focus === this.near ? (this.touch ? 'Tap: ' : '[E] ') : ''}${focus.label}${hint ? `\n${hint}` : ''}`)
        .setPosition(r.x + r.w / 2, Math.max(r.y - 6, 60)).setVisible(true).setAlign('center');
    } else this.prompt.setVisible(false);
  }

  protected banner(title: string, subtitle?: string) {
    const t = this.add.text(W / 2, 18, title, { fontFamily: FONT, fontSize: '34px', color: C.cream, backgroundColor: '#2b1d12dd', padding: { x: 16, y: 6 } }).setOrigin(0.5, 0).setDepth(40);
    this.pin(t, W / 2, 18);
    if (subtitle) this.pin(text(this, W / 2, 0, subtitle, 18, C.cream, { backgroundColor: '#2b1d12aa', padding: { x: 10, y: 3 } }).setOrigin(0.5, 0).setDepth(40), W / 2, 18 + t.height + 4);
  }
}
