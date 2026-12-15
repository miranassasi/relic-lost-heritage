import { fileURLToPath } from "node:url";
import hardhatEthers from "@nomicfoundation/hardhat-ethers";
import hardhatNodeTestRunner from "@nomicfoundation/hardhat-node-test-runner";
import { defineConfig } from "hardhat/config";

export default defineConfig({
  plugins: [hardhatEthers, hardhatNodeTestRunner],
  solidity: {
    version: "0.8.39",
    path: fileURLToPath(import.meta.resolve("solc/soljson.js")),
    settings: {
      // KUB's deployment guide targets Paris to avoid Shanghai's PUSH0.
      evmVersion: "paris",
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    default: {
      type: "edr-simulated",
      chainId: 31337,
      hardfork: "merge",
    },
    kubTestnet: {
      type: "http",
      chainId: 25925,
      url: "https://rpc-testnet.kubchain.io",
      accounts: [],
    },
    kubMainnet: {
      type: "http",
      chainId: 96,
      url: "https://rpc.kubchain.io",
      accounts: [],
    },
  },
});
