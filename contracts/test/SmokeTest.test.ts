import assert from "node:assert/strict";
import { test } from "node:test";
import { network } from "hardhat";
import { legacyFees } from "../scripts/legacyFees.js";

test("deploys and updates storage with legacy transactions on local Hardhat", async (t) => {
  const connection = await network.create("default");
  t.after(() => connection.close());
  assert.equal(connection.networkConfig.type, "edr-simulated");
  const { ethers } = connection;
  assert.equal((await ethers.provider.getNetwork()).chainId, 31337n);

  const smoke = await ethers.deployContract("SmokeTest", [], await legacyFees(ethers.provider));
  await smoke.waitForDeployment();
  assert.equal(smoke.deploymentTransaction()?.type, 0);
  assert.notEqual(await ethers.provider.getCode(await smoke.getAddress()), "0x");
  assert.equal(await smoke.value(), 0n);

  const tx = await smoke.increment(await legacyFees(ethers.provider));
  const receipt = await tx.wait();
  assert.equal(receipt?.status, 1);
  assert.equal(receipt.type, 0);
  assert.equal(await smoke.value(), 1n);
});
