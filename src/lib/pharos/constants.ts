export const ATLANTIC = {
  chainId: 688689,
  rpc: "https://atlantic.dplabs-internal.com",
  explorer: "https://atlantic.pharosscan.xyz",
  gasToken: "PHRS",
} as const;

export const SPONSORS = {
  faucet: "0x0873e89858d3b08da1b7bd63a8846a12ffdb1356",
  core: "0x78e4f60a08118f57b63f063bac296cc38a4ada66",
  registry: "0x6971878d08a820dcd2ac83a879752788ade4f6c5",
} as const;

/** Faucet settlement. Indexed user + period. Data words: value, quota charged, remaining. */
export const FAUCET_SETTLEMENT_TOPIC =
  "0x7aeb3a6fc5527c1e9210b99d13a68b8456610b8d2d24aa64cf8ae060a911f372";

export const SELECTORS = {
  allowanceOf: "0xbfd2385e",
  sponsoredTarget: "0x2819f26b",
  currentPeriod: "0x06040618",
} as const;

export const SAMPLES = {
  approved: "0x0a8de4509bf86c3f62e23668287d95c62336f1812935018d70d73ff7bfbf8b27",
  rejected: "0x8f416069eeb4e46aaba316880df30a5713783a879d02f846c745046a40a790c8",
  repeatApproved: "0xd20fad2767151d959e517411ab390c3ad60983144b1d21ef59d97bc279fb7834",
  repeatRejected: "0xefd87b782823d05d3cd7a2fd344757b305deb66f0757950877f7d5fe6bbbe844",
} as const;

export const KNOWN_SENDER = "0x72e01ef2de1e44aff77e2f7a8c0ad19e0301b17d";
export const SECOND_SPENDER = "0xbf0c0f6571c562d40f75044672bf8100fd2cc37f";

export const DEMO_ACCOUNTS = {
  spent: KNOWN_SENDER,
  repeat: SECOND_SPENDER,
  untouched: "0x1111111111111111111111111111111111111111",
} as const;

export const BOUNDARY_HASHES = [
  SAMPLES.approved,
  SAMPLES.rejected,
  SAMPLES.repeatApproved,
  SAMPLES.repeatRejected,
] as const;
