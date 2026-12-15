import { useEffect } from 'react';
import { Hotbar, Overlays, TopBar } from './components/Hud';
import { PhaserGame } from './game/PhaserGame';
import { init } from './state/store';

export function App() {
  useEffect(() => { void init(); }, []);
  return (
    <div className="app">
      <TopBar />
      <main className="stage">
        <PhaserGame />
        <Overlays />
        <div className="rotate-tip" aria-hidden>↻ Turn your phone sideways for a bigger view</div>
      </main>
      <Hotbar />
    </div>
  );
}
