import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test, type TestContext } from "node:test";
import { AbiCoder, keccak256, type Contract } from "ethers";
import { artifacts, network } from "hardhat";
import { legacyFees } from "../scripts/legacyFees.js";
import type balanceType from "../../src/config/balance.json";
const balance: typeof balanceType = JSON.parse(await readFile(new URL("../../src/config/balance.json", import.meta.url), "utf8"));
const eight = (tile: number) => Array<number>(8).fill(tile);

async function setup(t: TestContext) {
  const connection = await network.create("default");
  t.after(() => connection.close());
  const { ethers } = connection;
  const [alice,bob] = await ethers.getSigners();
  const fees = await legacyFees(ethers.provider);
  const factory = await ethers.getContractFactory("contracts/RelicGame.sol:RelicGame", alice);
  const deployment = await factory.getDeployTransaction(fees);
  const estimate = await alice.estimateGas(deployment);
  const game = await factory.deploy(fees) as Contract;
  await game.waitForDeployment();
  assert.equal(game.deploymentTransaction()?.type, 0);
  return { game, alice, bob, other: game.connect(bob) as Contract, fees, estimate };
}
async function start(game: Contract) {
  await (await game.registerPlayer()).wait();
  await (await game.completeTutorial()).wait();
}

test("registration, tutorial, invalid actions and whole-batch rollback", async t => {
  const { game, alice } = await setup(t);
  const player = () => game.getPlayer(alice.address);
  assert.equal((await player()).registered,false);
  await assert.rejects(game.completeTutorial(), /Tutorial unavailable/);
  await game.registerPlayer();
  assert.equal((await player()).coins,100n);
  assert.deepEqual(Array.from((await player()).toolLevels),[0n,0n,1n,0n]);
  await assert.rejects(game.registerPlayer(), /Already registered/);
  await assert.rejects(game.excavate(1,[0]), /City locked/);
  await game.completeTutorial();
  assert.equal((await player()).coins,130n);
  assert.equal((await player()).inventory[14],1n);
  assert.deepEqual(Array.from((await player()).toolLevels),[1n,0n,1n,1n]);
  await assert.rejects(game.completeTutorial(), /Tutorial unavailable/);
  const before = await player();
  for (const city of [0,2,4]) await assert.rejects(game.excavate(city,[0]), /City locked/);
  for (const batch of [[],Array(9).fill(0)]) await assert.rejects(game.excavate(1,batch), /Invalid batch/);
  for (const tile of [1,8,255]) await assert.rejects(game.excavate(1,[0,tile]), /Invalid tile/);
  for (const id of [0,14,15,16,17]) await assert.rejects(game.sellItem(id,1), /Invalid sale/);
  await assert.rejects(game.sellItem(1,0), /Invalid sale/);
  await assert.rejects(game.sellItem(1,1), /Insufficient items/);
  await assert.rejects(game.upgradeTool(1), /Upgrade unavailable/);
  await assert.rejects(game.upgradeTool(4), /Invalid tool/);
  await assert.rejects(game.upgradeTool(2), /Insufficient resources/);
  for (const city of [0,1,2,4]) await assert.rejects(game.restoreCity(city), /Restore unavailable/);
  assert.deepEqual((await player()).toArray(true),before.toArray(true));
});

test("escrow between two accounts, rejection paths and maker cancellation", async t => {
  const { game, other, alice, bob } = await setup(t);
  await start(game);
  await game.excavate(1,eight(0)); // guaranteed stone
  const a = () => game.getPlayer(alice.address);
  const b = () => game.getPlayer(bob.address);
  assert.equal((await game.getTrade(999)).status,0n);
  await assert.rejects(other.createTradeOffer(1,1,2,1), /Invalid offer/);
  for (const args of [[0,1,1,1],[1,1,14,1],[16,1,1,1],[1,1,1,1],[1,0,2,1],[1,1,2,0]]) {
    await assert.rejects(game.createTradeOffer(...args), /Invalid offer/);
  }
  await assert.rejects(game.createTradeOffer(2,1000,1,1), /Insufficient items/);
  const before = await a();
  const receipt = await (await game.createTradeOffer(2,3,1,1)).wait();
  const event = game.interface.parseLog(receipt.logs[0]);
  assert.equal(event?.name,"TradeCreated");
  const id = event!.args.offerId;
  assert.equal(event!.args.maker,alice.address);
  assert.equal((await a()).inventory[2],before.inventory[2]-3n);
  await assert.rejects(other.acceptTradeOffer(id), /Cannot accept/);
  await start(other);
  await assert.rejects(other.acceptTradeOffer(id), /Insufficient items/);
  await assert.rejects(game.acceptTradeOffer(id), /Cannot accept/);
  await assert.rejects(other.cancelTradeOffer(id), /Cannot cancel/);
  for (let i=0; i<20 && (await b()).inventory[1]===0n; i++) await other.excavate(1,eight(0));
  const taker = await b();
  await other.acceptTradeOffer(id);
  assert.equal((await game.getTrade(id)).status,2n);
  assert.equal((await a()).inventory[1],before.inventory[1]+1n);
  assert.equal((await b()).inventory[1],taker.inventory[1]-1n);
  assert.equal((await b()).inventory[2],taker.inventory[2]+3n);
  assert.deepEqual((await b()).discovered.toArray(true),taker.discovered.toArray(true));
  assert.equal((await b()).xp,taker.xp);
  await assert.rejects(other.acceptTradeOffer(id), /Cannot accept/);
  await assert.rejects(game.cancelTradeOffer(id), /Cannot cancel/);
  const saved = await a();
  const second = await (await game.createTradeOffer(2,1,1,1)).wait();
  const cancelId = game.interface.parseLog(second.logs[0])!.args.offerId;
  await game.cancelTradeOffer(cancelId);
  assert.deepEqual((await a()).toArray(true),saved.toArray(true));
  assert.equal((await game.getTrade(cancelId)).status,3n);
  await assert.rejects(game.cancelTradeOffer(cancelId), /Cannot cancel/);
  await assert.rejects(other.acceptTradeOffer(cancelId), /Cannot accept/);
});

test("three-city playthrough matches loot, pity, bundles, XP, achievements and costs", async t => {
  const { game, alice, fees, estimate } = await setup(t);
  await start(game);
  const player = () => game.getPlayer(alice.address);
  const pity = [0,0,0];
  let nonce = 0, maxGas = 0n;
  const firstFind = new Set<number>();
  const itemId = (key: string) => balance.items.find(i => i.key === key)!.id;
  async function mine(city: number, tiles: number[]) {
    const before = await player();
    const row = city-1;
    const def = balance.cities[row];
    const guarantees = balance.guarantees[def.id as keyof typeof balance.guarantees];
    const inventory = Array.from<bigint>(before.inventory);
    const discovery = Array.from<bigint>(before.discovered[row]);
    let mined = Number(before.mined[row]), xp = before.xp;
    for (const tile of tiles) {
      const ground = balance.tiles[tile];
      const overrides: Record<string,Record<string,string[]>> = balance.cityPoolOverrides;
      const pool = (overrides[def.id]?.[ground.id] ?? ground.pool).map(key=>balance.items[itemId(key)-1]);
      const weights = pool.map(i=>60*def.weights[balance.rarities.indexOf(i.rarity)]/pool.filter(j=>j.rarity===i.rarity).length);
      const hash = keccak256(AbiCoder.defaultAbiCoder().encode(["address","uint64","uint8","uint8"],[alice.address,++nonce,city,tile]));
      let roll = Number(BigInt(hash)%BigInt(weights.reduce((a,b)=>a+b)));
      let item = pool[weights.findIndex(weight=>(roll-=weight)<0)].id;
      const target = itemId(guarantees.pity.item);
      if (ground.id === guarantees.pity.tile && discovery[target] < (city===1?3n:2n)) {
        if (++pity[row] >= guarantees.pity.every) item = target;
        if (item === target) pity[row]=0;
      }
      if (!firstFind.has(item)) {
        xp += BigInt(({rare:30,epic:75,legendary:200} as Record<string,number>)[balance.items[item-1].rarity] ?? 0);
        firstFind.add(item);
      }
      inventory[item]++; discovery[item]++;
      if (++mined <= 24) xp += 5n;
      if (mined === 6) for(const [key,n] of Object.entries(guarantees.first6)) inventory[itemId(key)] += BigInt(n);
    }
    const receipt = await (await game.excavate(city,tiles,fees)).wait();
    if (tiles.length===8 && receipt.gasUsed>maxGas) maxGas=receipt.gasUsed;
    const after = await player();
    const flags = (after.achievementMasks[row]^before.achievementMasks[row]).toString(2).split("1").length-1;
    assert.equal(after.xp,xp+50n*BigInt(flags));
    assert.equal(after.coins,before.coins+20n*BigInt(flags));
    assert.deepEqual(Array.from(after.inventory),inventory);
    assert.deepEqual(Array.from(after.discovered[row]),discovery);
    assert.equal(after.mined[row],BigInt(mined));
  }
  async function finance(city: number, amount: number) {
    for(let round=0; round<40; round++) {
      const p = await player();
      if(p.coins>=BigInt(amount)) return;
      for(let id=1;id<=13;id++) {
        const reserve = ({2:6,4:6,5:3,9:2,12:1} as Record<number,number>)[id] ?? 0;
        const qty = p.inventory[id]-BigInt(reserve);
        if(qty>0n) {
          const prior = await player();
          await game.sellItem(id,qty);
          const after = await player();
          assert.equal(after.coins,prior.coins+qty*BigInt(balance.items[id-1].sellPrice!));
          assert.equal(after.inventory[id],prior.inventory[id]-qty);
          assert.deepEqual(after.discovered.toArray(true),prior.discovered.toArray(true));
        }
      }
      if((await player()).coins<BigInt(amount)) await mine(city,eight(city===1?4:6));
    }
    assert.fail("Failed to fund progression");
  }
  for(const city of [1,2,3]) {
    const tile = city===3?6:4;
    if(city===2) await assert.rejects(game.excavate(2,[3]), /Tool tier/);
    if (city > 1) await mine(city, [0,1,2,4,6,2,4,6]);
    await mine(city,eight(tile));
    await mine(city,eight(tile));
    await mine(city,eight(tile));
    const tool = city===1?2:0;
    while((await player()).toolLevels[tool] < BigInt(city+1)) {
      const p = await player();
      const tier = balance.toolTiers[Number(p.toolLevels[tool])];
      const [key,qty] = Object.entries(tier.materials)[0];
      const materialTile = key === "stone" ? 2 : 6;
      for(let i=0;i<50 && (await player()).inventory[itemId(key)] < BigInt(qty!);i++) {
        await mine(city,eight(materialTile));
      }
      await finance(city,tier.coins);
      const before = await player();
      await game.upgradeTool(tool);
      const after = await player();
      assert.equal(after.inventory[itemId(key)],before.inventory[itemId(key)]-BigInt(qty!));
      const bonus = (BigInt(after.achievementMasks[city-1])^BigInt(before.achievementMasks[city-1]))===4n;
      assert.equal(after.coins,before.coins-BigInt(tier.coins)+(bonus?20n:0n));
      assert.equal(after.xp,before.xp+25n+(bonus?50n:0n));
    }
    assert.equal((await player()).achievementMasks[city-1],7n);
    const price = [60,120,200][city-1];
    await finance(city,price);
    const before = await player();
    await game.restoreCity(city);
    const after = await player();
    assert.equal(after.coins,before.coins-BigInt(price)+20n+BigInt(balance.cities[city-1].reward));
    assert.equal(after.xp,before.xp+250n);
    assert.equal(after.unlockedCity,BigInt(Math.min(city+1,3)));
    assert.equal(after.achievementMasks[city-1],15n);
    assert.equal(after.finished,city===3);
    if(city<3) assert.equal(after.inventory[14+city],1n);
    if(city===1) assert.equal(after.toolLevels[1],1n);
    await assert.rejects(game.restoreCity(city), /Restore unavailable/);
  }
  assert.deepEqual(Array.from((await player()).achievementMasks),[15n,15n,15n]);
  for(let i=0;i<100 && !(await player()).inventory[12];i++) await mine(3,eight(6));
  await finance(3,350);
  await game.upgradeTool(0);
  assert.equal((await player()).toolLevels[0],5n);
  await assert.rejects(game.upgradeTool(0), /Upgrade unavailable/);
  await mine(1,[0,2,4,0,2,4,0,2]);
  const artifact = await artifacts.readArtifact("RelicGame");
  console.log("Runtime bytes", (artifact.deployedBytecode.length-2)/2, "deployment gas estimate",estimate.toString(),"highest measured 8-tile gas",maxGas.toString());
});

test("exported ABI matches the compiled game and the v2 Solidity signatures", async () => {
  const artifact = await artifacts.readArtifact("contracts/RelicGame.sol:RelicGame");
  const exported = JSON.parse(await readFile(new URL("../../src/blockchain/abi.json",import.meta.url),"utf8"));
  assert.deepEqual(exported,artifact.abi);
  const { Interface } = await import("ethers");
  const abi = new Interface(exported);
  const actual: string[] = [];
  abi.forEachFunction(fn => actual.push(fn.format("sighash")));
  assert.deepEqual(actual.sort(), [
    "registerPlayer()", "completeTutorial()", "excavate(uint8,uint8[])",
    "sellItem(uint8,uint32)", "upgradeTool(uint8)", "restoreCity(uint8)",
    "createTradeOffer(uint8,uint32,uint8,uint32)", "acceptTradeOffer(uint256)",
    "cancelTradeOffer(uint256)", "getPlayer(address)", "getTrade(uint256)",
  ].sort());
  assert.deepEqual(abi.getFunction("getPlayer")!.outputs.map(o=>o.format("full")),[
    "bool registered","bool tutorialDone","uint256 coins","uint256 xp","uint8 unlockedCity",
    "bool finished","uint8[4] toolLevels","uint32[17] inventory","uint32[17][3] discovered",
    "uint32[3] mined","uint8[3] achievementMasks",
  ]);
});
