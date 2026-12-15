import Phaser from 'phaser';
import { MUSEUM_EXHIBITS, rankFor } from '../../state/config';
import { totalDiscovered } from '../../state/rules';
import { store, travel } from '../../state/store';
import { H, W } from '../layout';
import { C, button, text } from '../ui';

export const ENDING_TITLE = 'Guardian of the Lost Heritage';

export class EndingScene extends Phaser.Scene {
  constructor() { super('Ending'); }

  create() {
    this.add.image(0, 0, 'map-museum').setOrigin(0).setDisplaySize(W, H);
    this.add.rectangle(0, 0, W, H, 0x2b1d12, 0.72).setOrigin(0);
    const p = store.get().snapshot;
    const exhibits = p ? MUSEUM_EXHIBITS.filter((id) => totalDiscovered(p, id) > 0).length : 0;
    text(this, W / 2, 170, '★ The Museum Lives Again ★', 56, '#f6d27a', { stroke: '#2b1d12', strokeThickness: 8 }).setOrigin(0.5);
    text(this, W / 2, 260, `Title earned: ${ENDING_TITLE}`, 34, C.cream).setOrigin(0.5);
    const lines = p ? [
      `Cities restored: 3 / 3`,
      `Exhibits discovered: ${exhibits} / ${MUSEUM_EXHIBITS.length}`,
      `Explorer XP: ${p.xp}  ·  Rank: ${rankFor(p.xp)}`,
      `Coins: ${p.coins}`,
      store.get().mode === 'local' ? 'LOCAL DEMO run — saved in this browser only' : 'Progress confirmed on KUB Chain',
    ] : ['No player loaded'];
    text(this, W / 2, 360, lines.join('\n'), 28, C.cream, { align: 'center', lineSpacing: 14 }).setOrigin(0.5, 0);
    text(this, W / 2, 680, 'Curator Malee: "Every hall is open again. Keep exploring — rarer finds still sleep underground."', 22, '#f3e3c3', { wordWrap: { width: 1100 }, align: 'center' }).setOrigin(0.5);
    button(this, W / 2 - 200, 820, '🏛 Museum', () => void travel({ scene: 'museum' }), 300, 60, C.green);
    button(this, W / 2 + 200, 820, '🗺 Keep exploring', () => void travel({ scene: 'worldmap' }), 300, 60);
    for (let i = 0; i < 40; i++) {
      const s = this.add.star(Math.random() * W, -20, 5, 4, 9, [C.gold, 0xf3e3c3, C.accent][i % 3]!);
      this.tweens.add({ targets: s, y: H + 20, angle: 360, delay: Math.random() * 3000, duration: 3000 + Math.random() * 2000, repeat: -1 });
    }
  }
}
