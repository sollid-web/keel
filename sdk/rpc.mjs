import { JsonRpcProvider, Network } from "ethers";
import { ATLANTIC } from "./constants.mjs";

/** A provider pinned to one chain, so a wrong RPC fails loudly instead of quietly. */
export function connect({ rpc = ATLANTIC.rpc, chainId = ATLANTIC.chainId } = {}) {
  const network = Network.from(BigInt(chainId));
  return new JsonRpcProvider(rpc, network, { staticNetwork: network, batchMaxCount: 1 });
}
