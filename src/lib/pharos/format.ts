export function formatPhrs(wei: string): string {
  const negative = wei.startsWith("-");
  const raw = negative ? wei.slice(1) : wei;
  const value = BigInt(raw);
  const base = 10n ** 18n;
  const whole = value / base;
  const frac = (value % base).toString().padStart(18, "0").replace(/0+$/, "");
  const body = frac ? `${whole.toString()}.${frac}` : whole.toString();
  return `${negative ? "-" : ""}${body} PHRS`;
}

export function formatGwei(wei: string): string {
  const value = BigInt(wei);
  const base = 10n ** 9n;
  const whole = value / base;
  const frac = (value % base).toString().padStart(9, "0").replace(/0+$/, "");
  return frac ? `${whole.toString()}.${frac} gwei` : `${whole.toString()} gwei`;
}

export function shortAddr(addr: string): string {
  if (addr.length < 12) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function shortHash(hash: string): string {
  if (hash.length < 16) return hash;
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
