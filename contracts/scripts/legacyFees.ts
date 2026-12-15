import type { HardhatEthersProvider } from "@nomicfoundation/hardhat-ethers/types";

// Use the node's gas price explicitly to avoid EIP-1559 fee estimation on KUB.
export async function legacyFees(provider: HardhatEthersProvider) {
  const gasPrice = BigInt(await provider.send("eth_gasPrice", []));
  return { type: 0, gasPrice };
}
