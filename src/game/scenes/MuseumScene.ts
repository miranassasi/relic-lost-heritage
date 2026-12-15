import { CITIES, MUSEUM_EXHIBITS } from '../../state/config';
import { totalDiscovered } from '../../state/rules';
import { help, openPanel, register, showDialog, store, toast, travel } from '../../state/store';
import { MUSEUM, px } from '../layout';
import { C, text } from '../ui';
import { WalkScene } from './WalkScene';

export class MuseumScene extends WalkScene {
  constructor() { super('Museum'); }

  create() {
    const h = MUSEUM.hotspots;
    this.setupWorld('map-museum', MUSEUM.spawn, MUSEUM.walk, MUSEUM.block);
    const done = () => !!store.get().snapshot?.tutorialDone;
    const needTutorial = () => showDialog({ speaker: 'Curator Malee', lines: ['Not yet, explorer! First, dig at the patch beyond the top-left garden path.'] });

    this.addHotspot({ id: 'gate', label: 'Garden Dig Path', rect: h.gate, hint: () => (done() ? 'Tutorial patch (done)' : 'Start here!'),
      action: () => void travel({ scene: done() ? 'worldmap' : 'tutorial' }) });
    this.addHotspot({ id: 'map', label: 'World Map Desk', rect: h.map, action: () => (done() ? void travel({ scene: 'worldmap' }) : needTutorial()) });
    this.addHotspot({ id: 'lab', label: 'Research Lab — Quests', rect: h.lab, action: () => openPanel('progress') });
    this.addHotspot({ id: 'collection', label: 'Collection Cabinets', rect: h.collection, action: () => openPanel('collection') });
    this.addHotspot({ id: 'skeleton', label: 'Dinosaur Exhibit', rect: h.skeleton, action: () => openPanel('collection') });
    this.addHotspot({ id: 'board', label: 'Explorer Ranking Board', rect: h.board, action: () => openPanel('ranking') });
    this.addHotspot({ id: 'workshop', label: 'Tool Workshop', rect: h.workshop, action: () => openPanel('workshop') });
    this.addHotspot({ id: 'reception', label: 'Reception — Sell Finds', rect: h.reception, action: () => openPanel('inventory') });

    // Collection progress overlays (the baked-in art itself is decorative and never changes).
    const col = px(h.collection); const sk = px(h.skeleton);
    const colText = text(this, col.x + col.w / 2, col.y + col.h + 6, '', 18, C.cream, { backgroundColor: '#2b1d12cc', padding: { x: 6, y: 2 } }).setOrigin(0.5, 0).setDepth(7);
    const skText = text(this, sk.x + sk.w / 2, sk.y + sk.h + 70, '', 18, C.cream, { backgroundColor: '#2b1d12cc', padding: { x: 6, y: 2 } }).setOrigin(0.5, 0).setDepth(7);
    const refresh = () => {
      const p = store.get().snapshot; if (!p) return;
      const found = MUSEUM_EXHIBITS.filter((id) => totalDiscovered(p, id) > 0).length;
      const restored = CITIES.filter((c) => ((p.achievementMasks[c.id - 1] ?? 0) & 8) !== 0).length;
      colText.setText(`Exhibits ${found}/${MUSEUM_EXHIBITS.length}`);
      skText.setText(p.finished ? '★ Final exhibition open ★' : `Cities restored ${restored}/3`);
    };
    this.watch(refresh); refresh();
    this.banner('The Forgotten Museum', this.sys.game.device.input.touch ? 'Tap the ground to walk · tap a glowing spot to use it' : 'WASD / arrows or click to walk · E or click a glowing spot');
    this.intro();
  }

  private intro() {
    const s = store.get();
    if (!s.snapshot || s.dialog) return;
    if (!help.get().howTo) openPanel('help');
    if (!s.snapshot.registered) {
      showDialog({
        speaker: 'Curator Malee',
        lines: [
          'Welcome, explorer… this museum has been forgotten for years. Its halls are nearly empty.',
          'Help me fill it again: dig, discover and restore three excavation sites across the land.',
          s.mode === 'chain' ? 'First, register your explorer on KUB Chain. Approve the transaction in your wallet.' : 'Here is a basic Shovel. (LOCAL DEMO: progress is saved in this browser only.)',
        ],
        onDone: () => void register().then((ok) => {
          if (ok) showDialog({ speaker: 'Curator Malee', lines: ['Shovel received! There is a patch of soft soil out past the top-left garden path. Dig there first.'] });
        }),
      });
    } else if (!s.snapshot.tutorialDone) {
      toast('Head to the top-left garden path to dig your first patch.', 'info');
    }
  }
}
