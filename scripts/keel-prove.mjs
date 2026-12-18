#!/usr/bin/env node
/**
 * Re-read the four boundary receipts from Atlantic and exit 0 only if every
 * fee check passes and the second sender was not debited by the first.
 *
 *   npm run prove
 */
import { renderPacket } from "../src/lib/pharos/packet.ts";
import { proveBoundaries } from "../src/lib/pharos/prove.ts";

const result = await proveBoundaries();
process.stdout.write(
  `${renderPacket({ reports: result.reports, slots: result.slots, live: true })}\n`,
);
process.stdout.write(
  `${result.passed}/${result.total} checks · ${result.independent ? "accounts independent" : "NOT independent"}\n`,
);
process.stdout.write(result.ok ? "PASS\n" : "FAIL\n");
process.exit(result.ok ? 0 : 1);
