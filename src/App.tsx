import { useEffect } from 'react';
import { Hotbar, Overlays, TopBar } from './components/Hud';
import { PhaserGame } from './game/PhaserGame';
import { restoreWallet, useGame } from './state/store';
import { WalletGateway } from './components/WalletGateway';

export function App() {
  const ready = useGame(s => s.session === 'ready');
  useEffect(() => { void restoreWallet(); }, []);
  if (!ready) return <WalletGateway />;
  return (
    <div className="app">
      <TopBar />
      <main className="stage">
        <PhaserGame />
        <Overlays />
      </main>
      <Hotbar />
    </div>
  );
}
