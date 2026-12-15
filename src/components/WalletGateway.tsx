import { METAMASK_UNAVAILABLE } from '../blockchain/walletProvider';
import { alternateNetwork } from '../state/chainLoader';
import { connectWallet, logout, register, setMode, useGame } from '../state/store';

const statusText = {
  disconnected: 'Choose how to play.',
  connecting: 'Waiting for wallet connection…',
  'checking-network': 'Checking wallet network…',
  'loading-player': 'Loading explorer…',
  'registration-required': 'Register this wallet to start playing.',
  ready: 'Explorer ready.',
  error: 'Session unavailable.',
};

function networkName(id?: number) {
  if (id === 96) return 'KUB Mainnet (96)';
  if (id === 25925) return 'KUB Testnet (25925)';
  return id === undefined ? 'Unknown' : `Chain ${id}`;
}

export function WalletGateway() {
  const { session, loading, account, targetChainId, connectedChainId, error, pending } = useGame(s => s);
  const testnet = import.meta.env.VITE_KUB_CHAIN_ID === '25925';
  const mobileWalletLink = error?.message === METAMASK_UNAVAILABLE && window.location.protocol === 'https:'
    ? `https://link.metamask.io/dapp/${window.location.host}${window.location.pathname}`
    : null;
  const busy = (session !== 'disconnected' && loading) || !!pending;
  return (
    <main className="modal-backdrop">
      <section className="modal" aria-labelledby="relic-title">
        <header className="modal-head"><h2 id="relic-title">RELIC: The Lost Heritage</h2></header>
        <div className="modal-body">
          <p role="status">{pending ?? statusText[session]}</p>
          <p className="muted">Target network: {networkName(targetChainId ?? (testnet ? 25925 : 96))}</p>
          <p className="muted">Wallet network: {networkName(connectedChainId)}</p>
          {account && <p style={{ overflowWrap: 'anywhere' }}>{account}</p>}
          {error && <p role="alert">{error.message}</p>}
          <div className="mode-pick">
            {session === 'registration-required' && <button className="btn" disabled={busy} onClick={() => void register()}>Register explorer</button>}
            {!testnet && <button className="btn" disabled={busy} onClick={() => void connectWallet('kub')}>Connect KUB Wallet</button>}
            <button className="btn ghost" disabled={busy} onClick={() => void connectWallet('metamask')}>{testnet ? 'Play Testnet Demo (MetaMask)' : 'Connect MetaMask'}</button>
            <button className="btn ghost" disabled={!!pending} onClick={() => void setMode('local')}>{testnet ? 'Play Offline' : 'Play Demo'}</button>
            {session !== 'disconnected' && <button className="btn ghost" onClick={logout}>Clear game session</button>}
            {mobileWalletLink && <a className="btn ghost" href={mobileWalletLink}>Open in MetaMask Mobile</a>}
            {!busy && alternateNetwork.url && <a className="btn ghost" href={alternateNetwork.url}>{alternateNetwork.label}</a>}
          </div>
        </div>
      </section>
    </main>
  );
}
