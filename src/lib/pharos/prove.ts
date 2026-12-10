import { attribute, proofChecks, runsAreIndependent } from "./classify.ts";
import { loadReport, readAllowance } from "./chain.ts";
import { BOUNDARY_HASHES, DEMO_ACCOUNTS, SPONSORS } from "./constants.ts";
import type { Attribution, PackResult, ProofCheck, Report } from "./types";

export type HashProof = {
  ok: boolean;
  report: Report;
  attribution: Attribution;
  checks: ProofCheck[];
};

export type ProveResult = PackResult & {
  ok: boolean;
  passed: number;
  total: number;
  independent: boolean;
  sponsor: string;
  checks: { hash: string; items: ProofCheck[] }[];
};

export async function proveHash(hash: string): Promise<HashProof> {
  const report = await loadReport(hash);
  const checks = proofChecks(report);
  return {
    ok: checks.every((check) => check.pass),
    report,
    attribution: attribute(report),
    checks,
  };
}

export async function proveBoundaries(): Promise<ProveResult> {
  const reports: Report[] = [];
  for (const hash of BOUNDARY_HASHES) {
    reports.push(await loadReport(hash));
  }
  const slots = await Promise.all([
    readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.spent),
    readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.repeat),
    readAllowance(SPONSORS.faucet, DEMO_ACCOUNTS.untouched),
  ]);
  const checks = reports.map((report) => ({ hash: report.hash, items: proofChecks(report) }));
  const flat = checks.flatMap((row) => row.items);
  const passed = flat.filter((item) => item.pass).length;
  const independent = runsAreIndependent(reports);
  return {
    ok: passed === flat.length && independent,
    passed,
    total: flat.length,
    independent,
    sponsor: SPONSORS.faucet,
    reports,
    slots,
    checks,
  };
}
