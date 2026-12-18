// Pharos Atlantic defaults. Every one of these can be overridden from the CLI or the SDK.
export const ATLANTIC = Object.freeze({
  chainId: 688689n,
  rpc: "https://atlantic.dplabs-internal.com",
  explorer: "https://atlantic.pharosscan.xyz",
  gasToken: "PROS",
});

/** The event sponsor every challenge entrant shares. */
export const CHALLENGE_SPONSOR = "0xfa219F1493D5ee63cEbC266327E40F0A299D431B";
/** The only target ChallengeSponsor pays for, run(uint256). */
export const REFERENCE_APP = "0x8C8bd92385A2945b1C9Dc3e6E33b4b24E09c0983";
/** Pharos sponsor registry that holds each sponsor's locked pool and gas-price cap. */
export const SPONSOR_REGISTRY = "0x6971878d08a820dcD2aC83a879752788ADE4f6C5";

/** Native 0x53 sponsored transaction type. */
export const SPONSORED_TX_TYPE = 0x53;

export const PAYMENT_CONTEXT =
  "tuple(uint256 chainId,address sender,uint64 nonce,uint64 gasLimit,uint256 maxFeePerGas,uint256 effectivePriorityFeePerGas,tuple(address to,uint256 value,bytes data)[] calls,bytes payerData)";

/** ISponsor plus the read-only extras ChallengeSponsor exposes. Extras are optional. */
export const SPONSOR_ABI = [
  `function willPay(${PAYMENT_CONTEXT} ctx) returns (bool)`,
  `function checkPayment(${PAYMENT_CONTEXT} ctx) view returns (uint8 decision, uint256 reserveWei, uint256 remainingWei)`,
  "function remainingBudgetWei(address account) view returns (uint256)",
  "function granted(address account) view returns (bool)",
  "function paused() view returns (bool)",
  "function allowedTarget() view returns (address)",
  "function allowedSelector() view returns (bytes4)",
  "function maxGasLimitPerTx() view returns (uint64)",
  "function registry() view returns (address)",
  "event QuotaReserved(address indexed sender, uint64 indexed nonce, uint256 reservedWei, uint256 remainingWei)",
];

export const REGISTRY_ABI = [
  "function lockedBalanceOf(address sponsor) view returns (uint256)",
  "function maxGasPriceOf(address sponsor) view returns (uint256)",
  "function withdrawalOf(address sponsor) view returns (uint256 amount, uint256 readyBlock)",
];

/** keccak256("QuotaReserved(address,uint64,uint256,uint256)") */
export const QUOTA_RESERVED_TOPIC =
  "0x4efe7c07b1c032b2c32c584cfba83ea44201aebdfc312825258a9961cceba599";

/** Revert selectors Keel can name without an ABI. */
export const KNOWN_ERRORS = Object.freeze({
  "0xaf458c07": "ZeroInput()",
  "0x08c379a0": "Error(string)",
  "0x4e487b71": "Panic(uint256)",
});

/** Head-room Keel adds on top of the measured gas when it suggests a limit. */
export const GAS_HEADROOM_PERCENT = 20n;
