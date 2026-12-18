import { formatEther } from "ethers";

/** 0.000534770 PROS style, trimmed. */
export function pros(wei) {
  if (wei === null || wei === undefined) return "n/a";
  const value = BigInt(wei);
  const sign = value < 0n ? "-" : "";
  const text = formatEther(value < 0n ? -value : value);
  return `${sign}${text} PROS`;
}

export function gwei(wei) {
  if (wei === null || wei === undefined) return "n/a";
  const value = BigInt(wei);
  const whole = value / 1_000_000_000n;
  const frac = (value % 1_000_000_000n).toString().padStart(9, "0").replace(/0+$/, "");
  return `${whole}${frac ? `.${frac}` : ""} gwei`;
}

/** JSON.stringify that writes bigint as a decimal string. */
export function toJson(value) {
  return JSON.stringify(value, (_key, v) => (typeof v === "bigint" ? v.toString() : v), 2);
}

export function ceilDiv(a, b) {
  return (a + b - 1n) / b;
}
