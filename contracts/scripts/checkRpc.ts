import { network } from "hardhat";

// An explicit, read-only check. Local tests never contact either public RPC.
async function check(name: string, url?: string) {
  const connection = await network.create({ network: name, override: url ? { url } : {} });
  try {
    const { networkConfig, provider } = connection;
    const raw = await provider.request({ method: "eth_chainId" });
    const chainId = Number(raw);
    if (chainId !== networkConfig.chainId) throw new Error(`Unexpected chain ID ${raw}`);
    console.log(name, url ?? "default RPC", chainId, raw);
  } finally {
    await connection.close();
  }
}

function failedDns(error: unknown) {
  while (error instanceof Error) {
    if ("code" in error && error.code === "ENOTFOUND") return true;
    error = error.cause;
  }
  return false;
}

// Only probe the previous KUB testnet host on a DNS failure. Deployments never fail over.
const testnet = check("kubTestnet").catch(async (error) => {
  if (!failedDns(error)) throw error;
  console.warn("Default KUB Testnet DNS lookup failed. Checking the previous KUB endpoint.");
  await check("kubTestnet", "https://rpc-testnet.bitkubchain.io");
});
for (const result of await Promise.allSettled([testnet, check("kubMainnet")])) {
  if (result.status === "rejected") {
    console.error(result.reason);
    process.exitCode = 1;
  }
}
