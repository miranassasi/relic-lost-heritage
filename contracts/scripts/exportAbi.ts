import { mkdir, writeFile } from "node:fs/promises";
import { artifacts } from "hardhat";

const { abi } = await artifacts.readArtifact("contracts/RelicGame.sol:RelicGame");
const dir = new URL("../../src/blockchain/", import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL("abi.json", dir), JSON.stringify(abi, null, 2) + "\n");
