/** Mounts Phaser and routes scenes from store.location (Phaser never owns game balances). */
import Phaser from 'phaser';
import { useEffect, useRef } from 'react';
import { store, type SceneId } from '../state/store';
import { H, W } from './layout';
import { BootScene } from './scenes/BootScene';
import { CityScene } from './scenes/CityScene';
import { EndingScene } from './scenes/EndingScene';
import { MuseumScene } from './scenes/MuseumScene';
import { TutorialScene } from './scenes/TutorialScene';
import { WorldMapScene } from './scenes/WorldMapScene';

const KEYS: Record<Exclude<SceneId, 'boot'>, string> = {
  museum: 'Museum', tutorial: 'Tutorial', worldmap: 'WorldMap', city: 'City', ending: 'Ending',
};

export function PhaserGame() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO, parent: host.current!, width: W, height: H, backgroundColor: '#2b1d12',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [BootScene, MuseumScene, TutorialScene, WorldMapScene, CityScene, EndingScene],
      input: { keyboard: { capture: [] } },
    });
    if (import.meta.env.DEV) (window as unknown as { __relicGame: Phaser.Game }).__relicGame = game;
    let current = 'boot'; let currentCity: number | undefined;
    const route = () => {
      const loc = store.get().location;
      if (loc.scene === 'boot' || (loc.scene === current && loc.city === currentCity)) return;
      current = loc.scene; currentCity = loc.city;
      for (const s of game.scene.getScenes(true)) game.scene.stop(s.scene.key);
      game.scene.start(KEYS[loc.scene], { city: loc.city });
    };
    const unsub = store.subscribe(route);
    return () => { unsub(); game.destroy(true); };
  }, []);
  return <div ref={host} className="game-canvas" />;
}
