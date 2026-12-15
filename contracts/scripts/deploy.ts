import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import { artifacts, config, globalOptions, network } from "hardhat";
import { legacyFees } from "./legacyFees.js";

const target = globalOptions.network;
if (target !== "kubTestnet" && target !== "kubMainnet") {
  throw new Error("Choose a KUB deployment network explicitly.");
}
if (target === "kubMainnet" && process.env.RELIC_MAINNET_APPROVED !== "yes") {
  throw new Error("KUB Mainnet requires explicit team approval for this deployment.");
}

// Never publish the local smoke fixture. Only the future game contract is eligible.
const contract = "contracts/RelicGame.sol:RelicGame";
if (!(await artifacts.artifactExists(contract))) {
  throw new Error("RelicGame has not been built. No deployment was attempted.");
}

const envPath = new URL("../.env", import.meta.url);
if (existsSync(envPath)) loadEnvFile(envPath);
const { KUB_CHAIN_ID, KUB_RPC_URL, DEPLOYER_PRIVATE_KEY } = process.env;
const expected = config.networks[target].chainId;
if (!expected || KUB_CHAIN_ID !== String(expected)) {
  throw new Error(`KUB_CHAIN_ID must match ${target} (${expected}).`);
}
if (KUB_RPC_URL && new URL(KUB_RPC_URL).protocol !== "https:") {
  throw new Error("KUB_RPC_URL must use HTTPS.");
}
if (!DEPLOYER_PRIVATE_KEY || !/^(0x)?[\da-f]{64}$/i.test(DEPLOYER_PRIVATE_KEY)) {
  throw new Error("A valid local deployment credential is required.");
}

const connection = await network.create({
  network: target,
  override: KUB_RPC_URL ? { url: KUB_RPC_URL } : {},
});
try {
  const { ethers } = connection;
  const chainId = BigInt(await ethers.provider.send("eth_chainId", []));
  if (chainId !== BigInt(expected)) throw new Error("Unexpected KUB RPC chain ID.");

  const signer = new ethers.Wallet(DEPLOYER_PRIVATE_KEY, ethers.provider);
  const factory = await ethers.getContractFactory(contract, signer);
  const game = await factory.deploy(await legacyFees(ethers.provider));
  const tx = game.deploymentTransaction();
  if (!tx) throw new Error("Missing deployment transaction.");
  console.log("Transaction", tx.hash);
  const receipt = await tx.wait();
  if (receipt?.status !== 1 || !receipt.contractAddress ||
      (await ethers.provider.getCode(receipt.contractAddress)) === "0x") {
    throw new Error("Contract deployment could not be confirmed.");
  }
  console.log(target, "RelicGame", receipt.contractAddress);
} finally {
  await connection.close();
}
