const el = id => document.getElementById(id);
const testnet = 25925;
const mainnet = 96;
const reviewButtons = new Map([[testnet, el('review')], [mainnet, el('mainnet-review')]]);
const quotes = new Map();
let wallet;
let account;
let walletChain;
let artifact;
let quoteVersion = 0;
let busy = false;

const quantity = value => '0x' + value.toString(16);
function format(value, decimals) {
  const digits = BigInt(value).toString().padStart(decimals + 1, '0');
  const fraction = digits.slice(-decimals).replace(/0+$/, '');
  return digits.slice(0, -decimals) + (fraction ? '.' + fraction : '');
}

async function read(path) {
  const response = await fetch(path);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function gasLimit(q) {
  return (BigInt(q.gas) * 115n + 99n) / 100n;
}

function updateReview() {
  for (const [chain, button] of reviewButtons) {
    const quote = quotes.get(chain);
    const enabled = chain === testnet || artifact?.mainnetReviewEnabled === true;
    button.hidden = !enabled;
    button.disabled = !enabled || busy || !artifact || !account || walletChain !== chain ||
      !quote?.accountSpecific || BigInt(quote.balance) < gasLimit(quote) * BigInt(quote.gasPrice);
  }
}

async function refresh() {
  const version = ++quoteVersion;
  quotes.clear();
  updateReview();
  const selected = account;
  await Promise.all([[25925, 'testnet', 'tKUB'], [96, 'mainnet', 'KUB']].map(async ([chain, id, symbol]) => {
    el(id).textContent = 'Checking RPC…';
    try {
      const url = '/quote?chain=' + chain + (selected ? '&address=' + selected : '');
      const q = await read(url);
      if (version !== quoteVersion) return;
      quotes.set(chain, q);
      const price = BigInt(q.gasPrice);
      el(id).textContent = [
        `RPC chain verified: ${q.chainId}`,
        `Balance: ${q.balance ? format(q.balance, 18) + ' ' + symbol : 'connect MetaMask to check'}`,
        `Gas price: ${format(price, 9)} gwei · Estimated gas: ${BigInt(q.gas)}`,
        `Estimated fee: ${format(price * BigInt(q.gas), 18)} ${symbol}`,
        ...(chain === testnet || artifact?.mainnetReviewEnabled ? [`Fee cap with 15% gas buffer: ${format(price * gasLimit(q), 18)} ${symbol}`] : []),
        ...(q.accountSpecific ? [] : ['Estimate without a funded sender.']),
        ...(q.accountEstimateError ? [q.accountEstimateError] : []),
      ].join('\n');
      updateReview();
    } catch (error) {
      if (version === quoteVersion) el(id).textContent = error.message;
    }
  }));
}

async function findMetaMask() {
  return new Promise(resolve => {
    function finish(provider) {
      clearTimeout(timer);
      window.removeEventListener('eip6963:announceProvider', announce);
      resolve(provider);
    }
    function announce({ detail }) {
      if (detail?.info?.rdns === 'io.metamask' && detail.provider?.request) finish(detail.provider);
    }
    const timer = setTimeout(() => finish(window.ethereum?.isMetaMask ? window.ethereum : undefined), 400);
    window.addEventListener('eip6963:announceProvider', announce);
    window.dispatchEvent(new Event('eip6963:requestProvider'));
  });
}

async function syncWallet() {
  account = undefined;
  walletChain = undefined;
  quotes.clear();
  updateReview();
  const version = ++quoteVersion;
  const [[address], chain] = await Promise.all([
    wallet.request({ method: 'eth_accounts' }), wallet.request({ method: 'eth_chainId' }),
  ]);
  if (version !== quoteVersion) return;
  account = address;
  walletChain = Number(chain);
  el('wallet').textContent = account ? `${account} · wallet chain ${walletChain}` : 'Wallet disconnected';
  await refresh();
}

function notify(error) { el('status').textContent = error.message; }

el('connect').addEventListener('click', async () => {
  el('connect').disabled = true;
  el('status').textContent = '';
  try {
    wallet = await findMetaMask();
    if (!wallet) throw new Error('Open this exact loopback URL in a browser with MetaMask installed.');
    await wallet.request({ method: 'eth_requestAccounts' });
    for (const event of ['accountsChanged', 'chainChanged', 'disconnect'])
      wallet.on?.(event, () => void syncWallet().catch(notify));
    await syncWallet();
  } catch (error) {
    el('connect').disabled = false;
    notify(error);
  }
});

el('refresh').addEventListener('click', () => void (wallet ? syncWallet() : refresh()).catch(notify));

async function reviewDeployment(chain, button) {
  if (button.disabled) return;
  busy = true;
  updateReview();
  const sender = account;
  const q = quotes.get(chain);
  try {
    const [[selected], selectedChain] = await Promise.all([
      wallet.request({ method: 'eth_accounts' }), wallet.request({ method: 'eth_chainId' }),
    ]);
    if (selected !== sender || Number(selectedChain) !== chain || q !== quotes.get(chain)) {
      throw new Error('Wallet or quote changed. Refresh and review the fee again.');
    }
    const hash = await wallet.request({
      method: 'eth_sendTransaction',
      params: [{ from: sender, data: artifact.bytecode, value: '0x0', type: '0x0',
        chainId: quantity(chain), gas: quantity(gasLimit(q)), gasPrice: q.gasPrice }],
    });
    const link = document.createElement('a');
    const explorer = chain === testnet ? 'https://testnet.kubscan.com' : 'https://kubscan.com';
    link.href = explorer + '/tx/' + encodeURIComponent(hash);
    link.textContent = hash;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    el('status').replaceChildren('Submitted. Check receipt and contract address: ', link);
    quotes.clear();
  } catch (error) {
    notify(error);
  } finally {
    busy = false;
    updateReview();
  }
}

for (const [chain, button] of reviewButtons)
  button.addEventListener('click', () => void reviewDeployment(chain, button));

try {
  artifact = await read('/artifact');
  if (!artifact.abi.some(entry => entry.type === 'function' && entry.name === 'getPlayer')) {
    throw new Error('Unexpected RelicGame ABI.');
  }
  el('artifact').textContent = 'Creation bytecode SHA-256: ' + artifact.sha256;
  await refresh();
} catch (error) {
  notify(error);
}
