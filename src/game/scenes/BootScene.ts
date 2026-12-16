import Phaser from 'phaser';
import assets from '../../config/assets.json';
import { store, travel } from '../../state/store';
import { preloadAudio, startMusic } from '../audio';
import { C, EXPLORER, text } from '../ui';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    const bar = this.add.rectangle(768 - 300, 540, 0, 24, C.gold).setOrigin(0, 0.5);
    this.add.rectangle(768, 540, 604, 28).setStrokeStyle(3, C.parchment);
    text(this, 768, 470, 'RELIC — The Lost Heritage', 40, C.cream).setOrigin(0.5);
    this.load.on('progress', (v: number) => bar.setSize(600 * v, 24));
    this.load.on('loaderror', (f: Phaser.Loader.File) => text(this, 768, 600, `Missing asset: ${f.src}`, 20, '#ff8a7a').setOrigin(0.5));
    this.load.image('map-museum', assets.maps.museum.path);
    this.load.image('map-khon_kaen', assets.maps.khon_kaen.path);
    this.load.image('map-ayutthaya', assets.maps.ayutthaya.path);
    this.load.image('map-bangkok', assets.maps.bangkok.path);
    // 1402x1122 sheet: 280px cells (5 cols x 4 rows); 2px right/bottom margin is ignored.
    this.load.spritesheet('tools', assets.toolSheet.path, { frameWidth: 280, frameHeight: 280 });
    // Cleaned explorer sheet built by tools/build_character_sheet.py from explorer-source.png.
    this.load.spritesheet('explorer', EXPLORER.path, { frameWidth: EXPLORER.frameW, frameHeight: EXPLORER.frameH });
    preloadAudio(this);
  }

  create() {
    startMusic(this);
    EXPLORER.dirs.forEach((dir, row) => {
      if (!this.anims.exists(`walk-${dir}`)) {
        this.anims.create({ key: `walk-${dir}`, frames: this.anims.generateFrameNumbers('explorer', { start: row * 4, end: row * 4 + 3 }), frameRate: 8, repeat: -1 });
      }
    });
    const go = () => { if (!store.get().loading) { unsub(); void travel({ scene: 'museum' }); } };
    const unsub = store.subscribe(go);
    go();
  }
}
