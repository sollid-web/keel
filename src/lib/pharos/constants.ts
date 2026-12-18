export const ATLANTIC = {
  chainId: 688689,
  rpc: "https://atlantic.dplabs-internal.com",
  explorer: "https://atlantic.pharosscan.xyz",
  gasToken: "PROS",
} as const;

export const SPONSORS = {
  faucet: "0x0873e89858d3b08da1b7bd63a8846a12ffdb1356",
  core: "0x78e4f60a08118f57b63f063bac296cc38a4ada66",
  registry: "0x6971878d08a820dcd2ac83a879752788ade4f6c5",
  challenge: "0xfa219f1493d5ee63cebc266327e40f0a299d431b",
} as const;

export const REFERENCE_APP = "0x8c8bd92385a2945b1c9dc3e6e33b4b24e09c0983";

/** Faucet settlement. Indexed user + period. Data words: value, quota charged, remaining. */
export const FAUCET_SETTLEMENT_TOPIC =
  "0x7aeb3a6fc5527c1e9210b99d13a68b8456610b8d2d24aa64cf8ae060a911f372";

/** ChallengeSponsor QuotaReserved(address,uint64,uint256,uint256). */
export const QUOTA_RESERVED_TOPIC =
  "0x4efe7c07b1c032b2c32c584cfba83ea44201aebdfc312825258a9961cceba599";

export const SELECTORS = {
  allowanceOf: "0xbfd2385e",
  sponsoredTarget: "0x2819f26b",
  currentPeriod: "0x06040618",
  remainingBudget: "0x41c354d9",
  run: "0xa444f5e9",
} as const;

export const RUN_SUCCESS =
  "0xa444f5e90000000000000000000000000000000000000000000000000000000000000001";
export const RUN_REVERT =
  "0xa444f5e90000000000000000000000000000000000000000000000000000000000000000";

export const SAMPLES = {
  approved: "0x0a8de4509bf86c3f62e23668287d95c62336f1812935018d70d73ff7bfbf8b27",
  rejected: "0x8f416069eeb4e46aaba316880df30a5713783a879d02f846c745046a40a790c8",
  repeatApproved: "0xd20fad2767151d959e517411ab390c3ad60983144b1d21ef59d97bc279fb7834",
  repeatRejected: "0xefd87b782823d05d3cd7a2fd344757b305deb66f0757950877f7d5fe6bbbe844",
  control: "0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258",
  declined: "0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41",
  revert: "0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03",
  tamper: "0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166",
} as const;

export const KNOWN_SENDER = "0x72e01ef2de1e44aff77e2f7a8c0ad19e0301b17d";
export const SECOND_SPENDER = "0xbf0c0f6571c562d40f75044672bf8100fd2cc37f";

export const COHORT = {
  a: "0x6bbb0a68a299f7ba0d6e68f46680fdca877c9804",
  b: "0x3a8216111948cbaa4b0a7dec2864754ae1cd520c",
  c: "0x0a1e9b2e4667c92ae7650beaed7191eae70998bc",
} as const;

export const DEMO_ACCOUNTS = {
  spent: KNOWN_SENDER,
  repeat: SECOND_SPENDER,
  untouched: "0x1111111111111111111111111111111111111111",
} as const;

export const BOUNDARY_HASHES = [SAMPLES.control, SAMPLES.declined, SAMPLES.tamper, SAMPLES.revert] as const;