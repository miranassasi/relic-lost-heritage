import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const host = '127.0.0.1';
const port = 4174;
const mainnetReviewEnabled = process.argv.includes('--enable-mainnet-review');
const origin = `http://${host}:${port}`;
const networks = {
  '25925': 'https://rpc-testnet.bitkubchain.io',
  '96': 'https://rpc.bitkubchain.io',
};
const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/app.mjs': ['app.mjs', 'text/javascript; charset=utf-8'],
};

const artifact = JSON.parse(await readFile(new URL('../../artifacts/contracts/RelicGame.sol/RelicGame.json', import.meta.url)));
const info = JSON.parse(await readFile(new URL(`../../artifacts/build-info/${artifact.buildInfoId}.json`, import.meta.url)));
const constructor = artifact.abi.find(entry => entry.type === 'constructor');
if (info.input.settings.evmVersion !== 'istanbul' || constructor?.inputs.length ||
    !/^0x(?:[0-9a-f]{2})+$/i.test(artifact.bytecode)) {
  throw new Error('Compile the zero-argument RelicGame artifact for Istanbul before starting.');
}
const sha256 = createHash('sha256').update(Buffer.from(artifact.bytecode.slice(2), 'hex')).digest('hex');

async function rpc(chain, method, params = []) {
  const response = await fetch(networks[chain], {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error(`${method}: RPC HTTP ${response.status}`);
  const body = await response.json();
  if (body.error || !/^0x[0-9a-f]+$/i.test(body.result)) {
    throw new Error(`${method}: ${body.error?.message ?? 'invalid RPC response'}`);
  }
  return body.result;
}

async function quote(chain, address) {
  const chainId = Number(await rpc(chain, 'eth_chainId'));
  if (chainId !== Number(chain)) throw new Error(`RPC returned chain ${chainId}, expected ${chain}.`);
  const tx = { data: artifact.bytecode, value: '0x0' };
  const gasPrice = await rpc(chain, 'eth_gasPrice');
  let gas;
  let balance;
  let accountEstimateError;
  if (address) {
    balance = await rpc(chain, 'eth_getBalance', [address, 'latest']);
    try {
      gas = await rpc(chain, 'eth_estimateGas', [{ ...tx, from: address, gasPrice }]);
    } catch (error) {
      accountEstimateError = error.message;
    }
  }
  gas ??= await rpc(chain, 'eth_estimateGas', [tx]);
  return { chainId, gasPrice, gas, balance, accountEstimateError, accountSpecific: !!address && !accountEstimateError };
}

function send(res, status, content, type = 'application/json') {
  res.writeHead(status, {
    'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  });
  res.end(type === 'application/json' ? JSON.stringify(content) : content);
}

createServer(async (req, res) => {
  if (req.headers.host !== `${host}:${port}` || req.method !== 'GET' ||
      (req.headers.origin && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site') {
    send(res, 403, { error: 'Use the exact loopback URL from this machine.' });
    return;
  }
  try {
    const url = new URL(req.url, origin);
    if (Object.hasOwn(files, url.pathname)) {
      const [file, type] = files[url.pathname];
      send(res, 200, await readFile(new URL(file, import.meta.url)), type);
    } else if (url.pathname === '/artifact') {
      send(res, 200, { abi: artifact.abi, bytecode: artifact.bytecode, sha256, mainnetReviewEnabled });
    } else if (url.pathname === '/quote') {
      const chain = url.searchParams.get('chain');
      const address = url.searchParams.get('address');
      if (!Object.hasOwn(networks, chain) || (address !== null && !/^0x[0-9a-f]{40}$/i.test(address))) {
        send(res, 400, { error: 'Provide a KUB network and, optionally, a valid public address.' });
        return;
      }
      send(res, 200, await quote(chain, address));
    } else {
      send(res, 404, { error: 'Page not found.' });
    }
  } catch (error) {
    send(res, 502, { error: error.message });
  }
}).listen(port, host, () => console.log(`MetaMask deployment utility: ${origin}/`));
