import {
  BrowserProvider, Contract, Interface, ZeroAddress, formatEther, getAddress, isAddress, toQuantity,
  type Eip1193Provider, JsonRpcSigner, type Result, type TransactionReceipt,
} from 'ethers';
import abi from './abi.json';
import type { GameAdapter, PlayerSnapshot, CityId, TileId, ToolId, TradeOffer } from '../shared/protocol';
import type { ChainConfig } from '../state/chainLoader';

const iface = new Interface(abi);
const maxSafe = BigInt(Number.MAX_SAFE_INTEGER);

function integer(value: bigint, max = maxSafe): number {
  if (typeof value !== 'bigint' || value < 0n || value > max) throw new Error('Unsafe or invalid on-chain integer.');
  return Number(value);
}

function vector(values: bigint[], length: number, max?: bigint): number[] {
  if (!Array.isArray(values) || values.length !== length) throw new Error('Unexpected contract array length.');
  return values.map(v => integer(v, max));
}

function snapshot(p: Result): PlayerSnapshot {
  const levels = vector(p.toolLevels, 4, 5n);
  if (p.discovered.length !== 3) throw new Error('Unexpected discovery matrix.');
  return {
    registered: p.registered, tutorialDone: p.tutorialDone, coins: integer(p.coins), xp: integer(p.xp),
    unlockedCity: integer(p.unlockedCity, 3n) as PlayerSnapshot['unlockedCity'], finished: p.finished,
    toolLevels: [levels[0]!, levels[1]!, levels[2]!, levels[3]!],
    inventory: vector(p.inventory, 17), discovered: Array.from(p.discovered, row => vector(row as bigint[], 17)),
    mined: vector(p.mined, 3), achievementMasks: vector(p.achievementMasks, 3, 15n),
  };
}

function tradeId(id: string) {
  if (!/^\d{1,78}$/.test(id) || BigInt(id) >= 2n ** 256n) throw new Error('Invalid decimal offer ID.');
  return BigInt(id);
}

function walletError(e: unknown): Error {
  const err = e as {
    code?: unknown; message?: string; shortMessage?: string; reason?: string;
    info?: { error?: { message?: string; data?: { originalError?: { message?: string } } } };
  };
  const message = err?.message ?? String(e);
  if (err?.code === 4001 || err?.code === 'ACTION_REJECTED') return new Error('Request declined in wallet.');
  const rpcError = err?.info?.error;
  const gasError = [message, rpcError?.message, rpcError?.data?.originalError?.message].join(' ');
  if (err?.code === 'INSUFFICIENT_FUNDS' || /insufficient funds|insufficient balance for gas/i.test(gasError))
    return new Error('Insufficient KUB balance for gas on the selected network.');
  return new Error(err?.reason ?? err?.shortMessage ?? message);
}

type Session = { wallet: Eip1193Provider; provider: BrowserProvider; signer: JsonRpcSigner; account: string; contract: Contract };

export async function authorizeWallet(wallet: Eip1193Provider, { chainId, rpcUrl, explorerUrl }: Omit<ChainConfig, 'contractAddress'>, interactive: boolean, observeChain?: (chainId: number) => void) {
  if (interactive) await wallet.request({ method: 'eth_requestAccounts' });
  const chain = async () => {
    const id = BigInt(await wallet.request({ method: 'eth_chainId' }));
    observeChain?.(Number(id));
    return id;
  };
  if (await chain() !== BigInt(chainId)) {
    if (!interactive) throw new Error('Wrong network. Select the configured KUB network in your wallet.');
    const network = { chainId: toQuantity(chainId) };
    const change = () => wallet.request({ method: 'wallet_switchEthereumChain', params: [network] });
    try { await change(); } catch (e) {
      const error = e as { code?: number; data?: { originalError?: { code?: number } } };
      if (error?.code !== 4902 && error?.data?.originalError?.code !== 4902) throw e;
      const test = chainId === 25925;
      await wallet.request({ method: 'wallet_addEthereumChain', params: [{
        ...network, chainName: test ? 'KUB Testnet' : 'KUB Mainnet',
        nativeCurrency: { name: test ? 'Test KUB' : 'KUB', symbol: test ? 'tKUB' : 'KUB', decimals: 18 },
        rpcUrls: [rpcUrl], ...(explorerUrl && { blockExplorerUrls: [explorerUrl] }),
      }] });
      if (await chain() !== BigInt(chainId)) await change();
    }
  }
  if (await chain() !== BigInt(chainId)) throw new Error('Wrong network after wallet switch.');
  const [address] = await wallet.request({ method: 'eth_accounts' });
  if (!address) throw new Error('Unlock the wallet and authorize RELIC to connect.');
  const account = getAddress(address);
  return account;
}

class ChainAdapter implements GameAdapter {
  readonly mode = 'chain' as const;
  private session?: Session;
  private connecting?: Promise<{ account: string; chainId: number }>;
  private interacted = false;

  constructor(private config: ChainConfig, private wallet?: Eip1193Provider) {
    if (![96, 25925].includes(config.chainId)) throw new Error('Configure KUB Mainnet or Testnet.');
    if (!isAddress(config.contractAddress) || getAddress(config.contractAddress) === ZeroAddress)
      throw new Error('Configure a valid deployed RELIC contract address.');
  }

  connect(interactive = !this.interacted) {
    // The store can receive chainChanged while a switch prompt is still open.
    return this.connecting ??= this.open(interactive).catch(e => { throw walletError(e); })
      .finally(() => { this.connecting = undefined; });
  }

  private async open(interactive: boolean) {
    this.session = undefined;
    const wallet = this.wallet ?? (globalThis as { ethereum?: Eip1193Provider }).ethereum;
    if (!wallet?.request) throw new Error('Install or enable an injected wallet such as MetaMask.');
    const { chainId, contractAddress } = this.config;
    const account = await authorizeWallet(wallet, this.config, interactive);
    const provider = new BrowserProvider(wallet, chainId, { cacheTimeout: -1 });
    const signer = new JsonRpcSigner(provider, account);
    if (await provider.getCode(contractAddress) === '0x') throw new Error('No deployed contract code at the configured address.');
    const s = { wallet, provider, signer, account, contract: new Contract(contractAddress, abi, provider) };
    this.session = s;
    await this.check(s);
    this.interacted = true;
    return { account, chainId };
  }

  private current() {
    if (!this.session) throw new Error('Connect your KUB wallet first.');
    return this.session;
  }

  private async check(s: Session) {
    const [accounts, chain] = await Promise.all([
      s.wallet.request({ method: 'eth_accounts' }), s.wallet.request({ method: 'eth_chainId' }),
    ]);
    if (BigInt(chain) !== BigInt(this.config.chainId)) throw new Error('Wrong KUB network.');
    if (s !== this.session || accounts[0]?.toLowerCase() !== s.account.toLowerCase())
      throw new Error('Wallet account changed. Refresh the confirmed state.');
  }

  private async player(s: Session) {
    const p = snapshot(await s.contract.getFunction('getPlayer').staticCall(s.account));
    await this.check(s);
    return p;
  }

  async getPlayer() { return this.player(this.current()); }

  private async write(name: string, args: unknown[], event?: (r: TransactionReceipt, s: Session) => void) {
    const s = this.current();
    let hash: string | undefined;
    try {
      const gasPrice = BigInt(await s.provider.send('eth_gasPrice', []));
      const tx = { to: this.config.contractAddress, from: s.account, chainId: this.config.chainId,
        data: iface.encodeFunctionData(name, args), type: 0, gasPrice };
      await this.check(s);
      const registrationBalance = name === 'registerPlayer' ? await s.provider.getBalance(s.account) : undefined;
      const symbol = this.config.chainId === 25925 ? 'tKUB' : 'KUB';
      if (registrationBalance === 0n)
        throw new Error(`This wallet has 0 ${symbol}. Add ${symbol} on the connected network or switch wallets, then register again.`);
      const gasLimit = await s.signer.estimateGas(tx).catch(async error => {
        if (walletError(error).message === 'missing revert data' &&
            await s.provider.getBalance(s.account).catch(() => undefined) === 0n) {
          throw new Error('Insufficient KUB balance for gas on the selected network.');
        }
        throw error;
      });
      if (registrationBalance !== undefined && registrationBalance < gasLimit * gasPrice)
        throw new Error(`Registration needs about ${formatEther(gasLimit * gasPrice)} ${symbol} for gas. Add ${symbol} or switch wallets.`);
      await this.check(s);
      hash = await s.signer.sendUncheckedTransaction({ ...tx, gasLimit });
      const deadline = Date.now() + 180_000;
      let receipt = await s.provider.getTransactionReceipt(hash);
      while (!receipt && Date.now() < deadline) {
        await this.check(s);
        await new Promise(resolve => setTimeout(resolve, 1500));
        receipt = await s.provider.getTransactionReceipt(hash);
      }
      if (!receipt || receipt.status !== 1) throw new Error('Transaction did not confirm successfully.');
      await this.check(s);
      event?.(receipt, s);
      return { snapshot: await this.player(s), txHash: receipt.hash };
    } catch (e) {
      if (hash) throw new Error(`Check transaction ${hash} in the explorer before retrying. ${walletError(e).message}`);
      throw walletError(e);
    }
  }

  register() { return this.write('registerPlayer', []); }
  completeTutorial() { return this.write('completeTutorial', []); }
  excavate(city: CityId, tiles: TileId[]) { return this.write('excavate', [city, tiles]); }
  sell(id: number, qty: number) { return this.write('sellItem', [id, qty]); }
  upgrade(tool: ToolId) { return this.write('upgradeTool', [tool]); }
  restore(city: CityId) { return this.write('restoreCity', [city]); }
  async createTrade(give: number, giveQty: number, want: number, wantQty: number) {
    let offerId = '';
    const result = await this.write('createTradeOffer', [give, giveQty, want, wantQty], (receipt, s) => {
      for (const log of receipt.logs) {
        if (log.address.toLowerCase() !== this.config.contractAddress.toLowerCase()) continue;
        const e = iface.parseLog(log);
        if (e?.name === 'TradeCreated' && getAddress(e.args.maker) === s.account) {
          offerId = String(e.args.offerId);
          return;
        }
      }
      throw new Error('Missing TradeCreated event.');
    });
    return { ...result, offerId };
  }
  async acceptTrade(id: string) { return this.write('acceptTradeOffer', [tradeId(id)]); }
  async cancelTrade(id: string) { return this.write('cancelTradeOffer', [tradeId(id)]); }
  async getTrade(id: string): Promise<TradeOffer> {
    const s = this.current();
    const key = tradeId(id);
    const t = await s.contract.getFunction('getTrade').staticCall(key);
    await this.check(s);
    const status = ([undefined, 'open', 'accepted', 'cancelled'] as const)[integer(t.status, 3n)];
    if (!status) throw new Error('Unknown offer ID.');
    return { id: String(key), maker: getAddress(t.maker), giveItem: integer(t.giveItem), giveQty: integer(t.giveQty),
      wantItem: integer(t.wantItem), wantQty: integer(t.wantQty), status };
  }
}

export function createChainAdapter(config: ChainConfig, wallet?: Eip1193Provider) { return new ChainAdapter(config, wallet); }
