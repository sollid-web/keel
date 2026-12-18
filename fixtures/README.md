# Test fixtures

`contracts/` holds the Pharos challenge contracts, copied unchanged (apart from one import path) from the official starter kit, `code-tsao/pharos-sponsored-tx-challenge-starter-kit` at commit `1f17005`, under Apache-2.0:

- `ChallengeSponsor.sol`, `ReferenceApp.sol`: `contracts/`
- `ISponsor.sol`: `tracks/01-policy-contract/contracts/`
- `MockRegistry.sol`: the `MockRegistry` contract from `test/contracts/ChallengeSponsor.t.sol`

Keel's integration tests deploy them on a local chain with chain id 688689, so the checks run offline against the same policy code that runs on Atlantic. `artifacts.json` is built by `node fixtures/compile.mjs`.
