import { getAddress } from "ethers";
import { readSponsorState } from "./sponsor.mjs";

/** Budget snapshot for several accounts at one sponsor. Read-only. */
export async function budgets(provider, sponsor, accounts) {
  const rows = [];
  for (const account of accounts) {
    const addr = getAddress(account);
    const [state, balance, nonce] = await Promise.all([
      readSponsorState(provider, sponsor, addr),
      provider.getBalance(addr),
      provider.getTransactionCount(addr, "latest"),
    ]);
    rows.push({ account: addr, remainingWei: state.remainingWei, granted: state.granted, balanceWei: balance, nonce: BigInt(nonce) });
  }
  const head = await readSponsorState(provider, sponsor, null);
  const block = await provider.getBlockNumber();
  return { sponsor: head.sponsor, block: BigInt(block), paused: head.paused, allowedTarget: head.allowedTarget, allowedSelector: head.allowedSelector, maxGasLimitPerTx: head.maxGasLimitPerTx, vault: head.vault, accounts: rows };
}
