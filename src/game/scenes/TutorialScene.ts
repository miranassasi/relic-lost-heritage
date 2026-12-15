import Phaser from 'phaser';
import { TOOL_IDS } from '../../state/config';
import { completeTutorial, inputBlocked, register, showDialog, store, travel } from '../../state/store';
import { H, W } from '../layout';
import { C, button, text, toolFrame } from '../ui';

const DIG_HITS = 3;

/** One-time tutorial: zoomed view of the museum's garden path, a designated soft-soil patch holds the letter. */
export class TutorialScene extends Phaser.Scene {
  constructor() { super('Tutorial'); }

  create() {
    const zoom = 2.6; const cx = 0.33 * W; const cy = 0.16 * H;
    this.add.image(W / 2 - cx * zoom, Math.min(0, H / 2 - cy * zoom), 'map-museum').setOrigin(0).setScale(zoom);
    this.add.rectangle(0, 0, W, H, 0x2b1d12, 0.45).setOrigin(0);
    text(this, W / 2, 30, 'Garden Dig Patch — Tutorial', 36, C.cream, { backgroundColor: '#2b1d12dd', padding: { x: 14, y: 6 } }).setOrigin(0.5, 0);
    const hint = text(this, W / 2, H - 130, 'Select the Shovel and click the sparkling soil.', 24, C.cream, { backgroundColor: '#2b1d12dd', padding: { x: 12, y: 6 } }).setOrigin(0.5);
    button(this, 140, H - 60, '← Museum', () => void travel({ scene: 'museum' }), 200);

    const p = store.get().snapshot;
    if (p?.tutorialDone) {
      hint.setText('You already found the letter here. The World Map awaits!');
      button(this, W / 2, H / 2, 'Open World Map', () => void travel({ scene: 'worldmap' }), 300);
      return;
    }
    let hits = 0; let busy = false;
    const xs = [W / 2 - 200, W / 2, W / 2 + 200]; const Y = 470;
    xs.forEach((x, i) => {
      const special = i === 1;
      const tileG = this.add.rectangle(x, Y, 180, 180, 0x8a5a2b).setStrokeStyle(5, C.wood).setInteractive({ useHandCursor: true });
      for (let k = 0; k < 14; k++) this.add.circle(x - 75 + Math.random() * 150, Y - 75 + Math.random() * 150, 3 + Math.random() * 4, 0x5a3a1e);
      const hp = special ? text(this, x, Y + 110, `HP ${DIG_HITS}/${DIG_HITS}`, 20, C.cream).setOrigin(0.5) : null;
      if (special) {
        const glow = this.add.star(x + 50, Y - 50, 4, 6, 18, C.gold);
        this.tweens.add({ targets: glow, angle: 90, alpha: 0.3, yoyo: true, repeat: -1, duration: 700 });
      }
      tileG.on('pointerdown', async () => {
        if (busy || inputBlocked()) return;
        if (!special) { hint.setText('Just pebbles here. Try the sparkling patch!'); return; }
        if (store.get().selectedTool !== TOOL_IDS.shovel) { hint.setText('Soft soil needs the Shovel — press 3 or pick it in the hotbar.'); return; }
        hits += 1;
        const swing = this.add.image(x + 40, Y - 40, 'tools', toolFrame(TOOL_IDS.shovel, 1)).setDisplaySize(90, 90);
        this.tweens.add({ targets: swing, angle: -50, alpha: 0, duration: 260, onComplete: () => swing.destroy() });
        this.tweens.add({ targets: tileG, x: x + 6, yoyo: true, duration: 50, repeat: 1 });
        hp?.setText(`HP ${Math.max(0, DIG_HITS - hits)}/${DIG_HITS}`);
        if (hits < DIG_HITS) { hint.setText('Keep digging…'); return; }
        busy = true; tileG.setFillStyle(0x3b2716);
        hint.setText('Something is buried here…');
        if (!store.get().snapshot?.registered && !(await register())) { busy = false; return; }
        const ok = await completeTutorial();
        if (!ok) { busy = false; hits = DIG_HITS - 1; hint.setText('Could not save the find — click to retry.'); return; }
        const letter = text(this, x, Y, '✉️', 96).setOrigin(0.5);
        this.tweens.add({ targets: letter, y: Y - 120, scale: 1.3, duration: 700, ease: 'Back.Out' });
        showDialog({
          speaker: 'A Mysterious Letter',
          lines: [
            '"To whoever finds this: beneath the red earth of a northeastern plateau, great bones are waiting. Begin at the fossil fields."',
            'Curator Malee: A lead! I am giving you a Pickaxe and a Brush. Khon Kaen is now open on the World Map.',
          ],
          onDone: () => void travel({ scene: 'worldmap' }),
        });
      });
    });
  }
}
