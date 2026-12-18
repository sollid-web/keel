// A local chain with chain id 688689 running the real ChallengeSponsor policy code.
// Integration tests use it so Keel's checks are exercised offline, with no keys and no Atlantic access.
import { readFileSync } from "node:fs";
import { ContractFactory, JsonRpcProvider, Network, parseEther, parseUnits } from "ethers";
import events from "node:events";

events.defaultMaxListeners = 0; // many short CLI connections in tests
// ganache prints a native-module warning when it starts its server; it falls back to plain Node and works.
function muted(fn) {
  const saved = { error: console.error, warn: console.warn, log: console.log };
  const write = process.stderr.write;
  console.error = console.warn = console.log = () => {};
  process.stderr.write = () => true;
  const restore = () => {
    Object.assign(console, saved);
    process.stderr.write = write;
  };
  try {
    const out = fn();
    if (out && typeof out.then === "function") return out.finally(restore);
    restore();
    return out;
  } catch (error) {
    restore();
    throw error;
  }
}
const { default: ganache } = await muted(() => import("ganache"));

const { artifacts } = JSON.parse(readFileSync(new URL("../fixtures/artifacts.json", import.meta.url), "utf8"));

export const CHAIN_ID = 688689n;
export const RUN_SELECTOR = "0xa444f5e9";
export const GAS_CAP = 300_000n;
export const BUDGET = parseEther("0.02");

export async function startLocalChain() {
  const server = muted(() => ganache.server({
    chain: { chainId: Number(CHAIN_ID), hardfork: "shanghai" },
    wallet: { deterministic: true, totalAccounts: 5 },
    logging: { quiet: true },
  }));
  await muted(() => server.listen(0, "127.0.0.1"));
  const { port } = server.address();
  const rpc = `http://127.0.0.1:${port}`;
  const network = Network.from(CHAIN_ID);
  const provider = new JsonRpcProvider(rpc, network, { staticNetwork: network, batchMaxCount: 1, pollingInterval: 50 });

  const [owner, a, b, c] = await Promise.all([0, 1, 2, 3].map((i) => provider.getSigner(i)));
  const deploy = async (name, signer, ...args) => {
    const f = new ContractFactory(artifacts[name].abi, artifacts[name].bytecode, signer);
    const contract = await f.deploy(...args);
    await contract.waitForDeployment();
    return contract;
  };

  const registry = await deploy("MockRegistry", owner);
  const app = await deploy("ReferenceApp", owner);
  const sponsor = await deploy("ChallengeSponsor", owner, await registry.getAddress(), await app.getAddress(), RUN_SELECTOR, GAS_CAP, owner.address);
  await (await sponsor.setVaultMaxGasPrice(parseUnits("20", "gwei"))).wait();
  await (await sponsor.fundAndLock({ value: parseEther("10") })).wait();
  await (await sponsor.grantInitialBudget([a.address, b.address], BUDGET)).wait();
  await (await sponsor.setPaused(false)).wait();

  // A fresh account with no PROS and no history.
  const empty = "0x00000000000000000000000000000000000ee11a";

  return {
    rpc,
    provider,
    server,
    signers: { owner, a, b, c },
    addresses: {
      a: a.address,
      b: b.address,
      c: c.address,
      empty,
      sponsor: await sponsor.getAddress(),
      app: await app.getAddress(),
      registry: await registry.getAddress(),
    },
    contracts: { sponsor, app, registry },
    /** Throwaway keys ganache made for this run, so tests can sign 0x53 envelopes offline. */
    testKeyFor(address) {
      const accounts = server.provider.getInitialAccounts();
      return accounts[address.toLowerCase()].secretKey;
    },
    async stop() {
      provider.destroy();
      await server.close();
    },
  };
}
