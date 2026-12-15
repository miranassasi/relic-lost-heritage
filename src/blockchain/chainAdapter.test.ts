import { afterEach, expect, it, vi } from 'vitest';
import { Interface } from 'ethers';
import abi from './abi.json';
import { createChainAdapter } from './chainAdapter';

const config = { chainId: 25925, contractAddress: '0x' + '12'.repeat(20), rpcUrl: 'https://rpc-testnet.bitkubchain.io', explorerUrl: 'https://testnet.kubscan.com' };
const address = '0x' + '11'.repeat(20);
const iface = new Interface(abi);
function inject(overrides: Record<string, () => unknown> = {}) {
  const methods: Record<string, () => unknown> = {
    eth_requestAccounts: () => [address], eth_accounts: () => [address],
    eth_chainId: () => '0x6545', eth_getCode: () => '0x6000', ...overrides,
  };
  const request = vi.fn(async ({ method }: { method: string; params?: unknown }) => {
    if (!methods[method]) throw new Error('Unexpected RPC ' + method);
    return methods[method]();
  });
  vi.stubGlobal('ethereum', { request });
  return request;
}
afterEach(() => vi.unstubAllGlobals());

it('requires a configured KUB address and wallet', async () => {
  expect(() => createChainAdapter({ ...config, contractAddress: '' })).toThrow(/address/);
  expect(() => createChainAdapter({ ...config, chainId: 1 })).toThrow(/KUB/);
  vi.stubGlobal('ethereum', undefined);
  await expect(createChainAdapter(config).connect()).rejects.toThrow(/MetaMask/);
});
it('reports a rejected wallet request and missing deployed code', async () => {
  inject({ eth_requestAccounts: () => { throw { code: 4001 }; } });
  await expect(createChainAdapter(config).connect()).rejects.toThrow(/declined/);
  inject({ eth_getCode: () => '0x' });
  await expect(createChainAdapter(config).connect()).rejects.toThrow(/deployed contract code/);
});
it('adds the configured testnet when switching reports unknown chain', async () => {
  let chain = '0x1';
  const rpc = inject({
    eth_chainId: () => chain,
    wallet_switchEthereumChain: () => { throw { code: -32603, data: { originalError: { code: 4902 } } }; },
    wallet_addEthereumChain: () => { chain = '0x6545'; },
  });
  await expect(createChainAdapter(config).connect()).resolves.toEqual({ account: address, chainId: 25925 });
  expect(rpc).toHaveBeenCalledWith({ method: 'wallet_addEthereumChain', params: [
    expect.objectContaining({ chainId: '0x6545', rpcUrls: [config.rpcUrl], blockExplorerUrls: [config.explorerUrl], nativeCurrency: { name: 'Test KUB', symbol: 'tKUB', decimals: 18 } }),
  ] });
});
it('rejects a wallet remaining on the wrong network', async () => {
  inject({ eth_chainId: () => '0x1', wallet_switchEthereumChain: () => null });
  await expect(createChainAdapter(config).connect()).rejects.toThrow(/Wrong network/);
});
it('rejects balances exceeding the safe integer range', async () => {
  const row = Array(17).fill(0);
  inject({ eth_call: () => iface.encodeFunctionResult('getPlayer', [true,false,2n**53n,0,0,false,[0,0,1,0],row,[row,row,row],[0,0,0],[0,0,0]]) });
  const adapter = createChainAdapter(config);
  await adapter.connect();
  await expect(adapter.getPlayer()).rejects.toThrow(/Unsafe/);
});

it('checks registration funding before asking the wallet to estimate or send', async () => {
  const rpc = inject({
    eth_gasPrice: () => '0x6fc23ac00',
    eth_getBalance: () => '0x0',
  });
  const adapter = createChainAdapter(config);
  await adapter.connect();
  await expect(adapter.register()).rejects.toThrow(/This wallet has 0 tKUB/);
  expect(rpc).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'eth_estimateGas' }));
  expect(rpc).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'eth_sendTransaction' }));
});
