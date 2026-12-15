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
      // The AI Arcade kit targets Istanbul for KUB Mainnet compatibility.
      evmVersion: "istanbul",
      optimizer: { enabled: true, runs: 200 },
    },
  },
  networks: {
    default: {
      type: "edr-simulated",
      chainId: 31337,
      hardfork: "istanbul",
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
