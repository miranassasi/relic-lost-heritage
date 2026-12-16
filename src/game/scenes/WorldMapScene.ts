import Phaser from 'phaser';
import type { CityId } from '../../shared/protocol';
import { CITIES } from '../../state/config';
import { store, travel } from '../../state/store';
import { sfx } from '../audio';
import { CITY_LAYOUT, H, W } from '../layout';
import { C, button, text } from '../ui';

const POS: Record<CityId, [number, number]> = { 1: [330, 430], 2: [768, 620], 3: [1206, 430] };

export class WorldMapScene extends Phaser.Scene {
  private layer?: Phaser.GameObjects.Container;
  constructor() { super('WorldMap'); }

  create() {
    sfx('map_open', { vary: false });
    this.add.rectangle(0, 0, W, H, C.parchment).setOrigin(0);
    const g = this.add.graphics();
    g.lineStyle(10, C.border).strokeRect(24, 24, W - 48, H - 48).lineStyle(2, C.border).strokeRect(40, 40, W - 80, H - 80);
    for (let i = 0; i < 60; i++) g.fillStyle(C.parchmentDark, 0.6).fillCircle(60 + Math.random() * (W - 120), 60 + Math.random() * (H - 120), 4 + Math.random() * 18);
    // dotted expedition route
    const pts = [POS[1], POS[2], POS[3]];
    for (let i = 0; i < 2; i++) {
      const [a, b] = [pts[i]!, pts[i + 1]!];
      for (let t = 0.12; t < 0.9; t += 0.06) g.fillStyle(C.accent).fillCircle(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 5);
    }
    text(this, W / 2, 70, 'Expedition Map', 48).setOrigin(0.5, 0);
    text(this, W / 2, 130, 'Real-world-inspired sites · every artifact you find is a fictional collectible', 18, '#6b4a2b').setOrigin(0.5, 0);
    button(this, W / 2, H - 100, '🏛  Return to Museum', () => void travel({ scene: 'museum' }), 340, 58, C.green);
    const unsub = store.subscribe(() => this.draw());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);
    this.draw();
  }

  private draw() {
    const p = store.get().snapshot;
    this.layer?.destroy();
    const L = this.add.container(0, 0); this.layer = L;
    for (const c of CITIES) {
      const [x, y] = POS[c.id];
      const unlocked = !!p && c.id <= p.unlockedCity;
      const restored = !!p && ((p.achievementMasks[c.id - 1] ?? 0) & 8) !== 0;
      const card = this.add.container(x, y);
      const frame = this.add.rectangle(0, 0, 360, 330, restored ? C.gold : unlocked ? C.parchmentDark : 0xbfae8c).setStrokeStyle(5, C.wood);
      const img = this.add.image(0, -40, CITY_LAYOUT[c.id].mapKey).setDisplaySize(330, 220);
      if (!unlocked) img.setTint(0x55493a);
      const title = text(this, 0, 85, c.name, 30).setOrigin(0.5);
      const prev = CITIES[c.id - 2];
      const status = restored ? '✓ Restored' : unlocked ? 'Open — click to travel' : `🔒 Restore ${prev?.name ?? ''} to unlock`;
      const st = text(this, 0, 125, status, 18, restored ? '#5a3a1e' : unlocked ? '#5a7d3a' : '#6b4a2b').setOrigin(0.5);
      card.add([frame, img, title, st]);
      if (c.id === 3) card.add(text(this, 0, -140, 'temporary art', 14, C.cream, { backgroundColor: '#2b1d12aa', padding: { x: 4, y: 1 } }).setOrigin(0.5));
      if (unlocked) {
        card.setSize(360, 330).setInteractive({ useHandCursor: true })
          .on('pointerover', () => card.setScale(1.04)).on('pointerout', () => card.setScale(1))
          .on('pointerdown', () => void travel({ scene: 'city', city: c.id }));
      }
      L.add(card);
    }
  }
}
