import assert from "node:assert/strict";
import { test } from "node:test";
import { network } from "hardhat";
import { legacyFees } from "../scripts/legacyFees.js";

test("browser adapter uses real RelicGame receipts and account-specific state on local EDR", async t => {
  const c = await network.create({ network: "default", override: { chainId: 25925 } });
  t.after(() => c.close());
  const { ethers } = c;
  const [a,b] = await ethers.getSigners();
  const game = await ethers.deployContract("RelicGame", [], await legacyFees(ethers.provider));
  await game.waitForDeployment();
  let active = a.address;
  let changeAfterSend = false;
  let writes = 0;
  const wallet = {
    async request(args: {method: string; params?: unknown[]}) {
      if (["eth_accounts","eth_requestAccounts"].includes(args.method)) return [active];
      const result = await c.provider.request(args);
      if (args.method === "eth_sendTransaction") {
        writes++;
        if (changeAfterSend) active = b.address;
      }
      return result;
    },
  };
  Object.defineProperty(globalThis, "ethereum", { value: wallet, configurable: true });
  t.after(() => { Reflect.deleteProperty(globalThis,"ethereum"); });
  // The browser module is typechecked in the Vite workspace.
  const url = new URL("../../src/blockchain/chainAdapter.ts", import.meta.url);
  const { createChainAdapter } = await import(url.href);
  const adapter = createChainAdapter({chainId:25925, rpcUrl:"http://localhost", explorerUrl:"", contractAddress:await game.getAddress()});
  await adapter.connect();
  const registered = await adapter.register();
  const receipt = await ethers.provider.getTransactionReceipt(registered.txHash);
  assert.equal(receipt?.type,0);
  assert.equal(receipt.status,1);
  assert.equal(registered.snapshot.coins,100);
  assert.deepEqual(registered.snapshot.toolLevels,[0,0,1,0]);
  await adapter.completeTutorial();
  const batch = Array(8).fill(0);
  await adapter.excavate(1,batch);
  const offer = await adapter.createTrade(2,1,1,1);
  assert.equal(offer.offerId,"1");
  assert.equal((await adapter.getTrade("1")).status,"open");
  active = b.address;
  await assert.rejects(adapter.getPlayer(),/changed/);
  await adapter.connect();
  assert.equal((await adapter.getPlayer()).registered,false);
  await adapter.register();
  await adapter.completeTutorial();
  for(let i=0; i<10 && !(await adapter.getPlayer()).inventory[1]; i++) await adapter.excavate(1,batch);
  await adapter.acceptTrade("1");
  assert.equal((await adapter.getTrade("1")).status,"accepted");
  active = a.address;
  await adapter.connect();
  const second = await adapter.createTrade(2,1,1,1);
  await adapter.cancelTrade(second.offerId);
  assert.equal((await adapter.getTrade(second.offerId)).status,"cancelled");
  await assert.rejects(adapter.getTrade("999"),/Unknown offer/);
  await adapter.upgrade(2);
  const before = writes;
  changeAfterSend = true;
  await assert.rejects(adapter.sell(1,1),/Check transaction .*changed/i);
  assert.equal(writes,before+1);
});
