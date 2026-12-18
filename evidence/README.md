# Evidence

Everything a reviewer needs to check Keel's submission, and where it is.

| What the challenge asks for | File | How to re-check |
| --- | --- | --- |
| Confirmed transaction hashes, including Account B's control | [`../fixtures/atlantic-receipts.json`](../fixtures/atlantic-receipts.json), [`../cli/pinned.mjs`](../cli/pinned.mjs) | `npm run prove` re-reads all four from Atlantic |
| Initial account and quota snapshots | [`quota-snapshots.json`](quota-snapshots.json) | `npm test` checks it against the receipts. `node cli/keel.mjs budget <A> <B> <C> --json` reads today's values. |
| Fee-attribution write-up | [`../SUBMISSION_PROOF.md`](../SUBMISSION_PROOF.md) | `node cli/keel.mjs inspect <hash>` for each receipt |
| Boundary verification script and exact commands | [`../cli/keel.mjs`](../cli/keel.mjs) (`boundaries`, `prove`), [`../test/local.test.mjs`](../test/local.test.mjs) | `node cli/keel.mjs boundaries --a <A> --b <B> --c <C>`, `npm test` |

The four receipts (Pharos Atlantic, chain 688689, sponsor ChallengeSponsor `0xfa219F1493D5ee63cEbC266327E40F0A299D431B`):

| Receipt | Account | Class | Hash |
| --- | --- | --- | --- |
| Control: `run(1)` | B | `sponsor-paid` | [`0x3a8d…3258`](https://atlantic.pharosscan.xyz/tx/0x3a8d6a7aaa798c0113121efd32cf7e907b309bb9733a4f3de5b1949ff0a23258) |
| Boundary: C names A in `payerData` | C | `sender-charged-rejection` | [`0xf640…be41`](https://atlantic.pharosscan.xyz/tx/0xf64029d9a33b53a0b232e4d220982fa95f6f99c40fd58e579442985a7cfcbe41) |
| Boundary: `run(1)` with 1 wei attached | A | `sender-charged-rejection` | [`0x92ab…3166`](https://atlantic.pharosscan.xyz/tx/0x92ab564e639f27daab14c868949ef14f7d729255cd7683afcaec4fd200393166) |
| Boundary: `run(0)` approved, then reverted | A | `sponsored-revert` | [`0x81b1…db03`](https://atlantic.pharosscan.xyz/tx/0x81b1f09637389e99d6a9e96afbc7c89f53cdc343944968f3d8bed5a62748db03) |

No private key, seed phrase or `.env` file is in this repository.
