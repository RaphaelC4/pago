# Audit package

> Prepared 2026-12-02 at commit `52fc30b` so an external reviewer can start on day one. **No external audit has been performed.** This document is scope, evidence and reproduction instructions — it is not a report, and nothing here should be read as a security guarantee. Pago's status remains *not externally audited* everywhere it is stated ([`README.md`](../README.md), [`PRODUCT.md` limits](PRODUCT.md#limits)).

## Scope

All production Solidity, 1,510 lines, **zero external imports** — every line is in this repo:

| File | Lines | What it is |
|---|---|---|
| [`contracts-evm/src/Pago.sol`](../contracts-evm/src/Pago.sol) | 992 | The escrow: link creation, payment (direct + EIP-3009 gasless), rule evaluation, claim, owed-ledger, the two-leg pin check |
| [`contracts-evm/src/circuits/Split3.sol`](../contracts-evm/src/circuits/Split3.sol) | 207 | Circuit 1: selects between the two split tables; exhaustive 32,768-vector verification documented in [`TECHNICAL.md`](TECHNICAL.md) |
| [`contracts-evm/src/circuits/AmountAtLeast.sol`](../contracts-evm/src/circuits/AmountAtLeast.sol) | 158 | Circuit 2 (taped out): amount threshold; full 1,024-vector input space |
| [`contracts-evm/src/Tap02.sol`](../contracts-evm/src/Tap02.sol) | 126 | TAP-02 simulator used by tests and the on-page prover |
| [`contracts-evm/src/IRuleProcessor.sol`](../contracts-evm/src/IRuleProcessor.sol) | 27 | The interface Pago staticcalls |

**Deployed instances under review** (X Layer mainnet, chain 196 — full record in [`DEPLOYMENTS.md`](DEPLOYMENTS.md)):

| | |
|---|---|
| Pago (current) | `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`, deployed 2026-11-28, tx `0x80b8b631…95db1` |
| Processor + Split3 circuit 1 | `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4` (beacon `0xf70d1ed4…0991c` → implementation `0x977f2178…5f29b2`) |
| Tokens | USD₮0 `0x779Ded0c9e1022225f8E0630b35a9b54bE713736`, USDG `0x4ae46a509F6b1D9056937BA4500cb143933D2dc8` |
| Fee account (immutable) | `0x7FCe520D881454EA234d371E1256B75843609b62` |
| Superseded mainnet builds | `0x2fC4180d…9F537D3e` (pre-front-run-fix), `0xd63Ae612…68E492c` (gasless selector bug — **do not use**, never took a link) |
| Testnet (MOCK) | `0x51758C07fCe03F75F767B0AD7d279de2334e8396` + stand-in `0x035E3638a05a70CB32FA831be985DdFfb6CD8505` — labelled MOCK everywhere; not hardware |

**Out of scope for a contract review:** the frontend (static, no keys, no custody), the docs, and the TapeOut hardware itself — though the *binding* between Pago and the processor (codehash pin, beacon read, netlist hash) is in scope, because that is where the trust lands.

## Trust model, in one paragraph

Nobody can change a deployed Pago: no admin key, no proxy, no pause. The contract holds a payment only between `pay` and `claim`, holds no standing approvals, and pays only the two tables fixed at creation. The evaluator's output is a single bit that *selects* between those tables — it can never invent a split, recipient or amount — and if anything about the evaluator misbehaves (revert, wrong length, dirty padding, gas hog, vanished code) the default table pays instead. `evaluatorPinned` may only become true through a two-leg constructor check against recorded codehashes, never through the change detector.

## What has already been found

Two findings, each with write-up, fix and regression test: [`BUG-HISTORY.md`](BUG-HISTORY.md) — a gasless selector bug and a signature front-run, both found after launch and both caught by this repo's tests before user funds were affected; the response pattern is documented in [`README.md#security-fixes-found-after-launch`](../README.md#security-fixes-found-after-launch). An auditor should treat BUG-HISTORY as *prior findings already fixed*, not as remaining issues — and should not assume it is complete.

The ten contract rules and how each is implemented and tested: [`RESEARCH.md`](RESEARCH.md) §16 ("The audit — every rule, as implemented"). That review was **against the code alone, by the authors** — the strongest internal evidence, still internal.

## Evidence, measured 2026-12-02 at `52fc30b`

| Layer | Result | Reproduce |
|---|---|---|
| Local forge suite (rules, invariants, fuzz, front-run, gasless-shape) | **126 passed, 0 failed** (66.7s) | `cd contracts-evm; forge test --no-match-contract "Fork\|Container\|DemoCircuits\|NetlistRef\|ShellProbe\|QuoteDryRun\|MintPriceProbe"` |
| Live-RPC fork suites (pin check, evaluator, container, netlist byte-equality, probes) | **52 passed, 0 failed** (597.1s), same day | `$env:XLAYER_RPC="https://rpc.xlayer.tech"; forge test --match-contract "Fork\|Container\|DemoCircuits\|NetlistRef\|ShellProbe\|QuoteDryRun\|MintPriceProbe"` |
| **Full forge suite combined** | **178 passed, 0 failed** | both commands above |
| Invariants | 4 invariants + 256-run conservation fuzz: **128,000 handler calls, 0 reverts** | `test/Pago.invariant.t.sol` |
| Frontend suites (ABI codec, EIP-3009 replay, payouts, receipts, TAP-02 sweep, prove paths) | 6 suites, documented in [`README.md`](../README.md#tests) | `node frontend/test/<name>.mjs` |
| Exhaustive circuit verification | Split3: all 32,768 vectors; AmountAtLeast: all 1,024 | on-page *Prove the rules* or [`TECHNICAL.md`](TECHNICAL.md) |

Caveat an auditor should know: the fork suites read live chain state and can fail on RPC flakiness rather than code; the local suite is deterministic. Test *presence* is evidence of intent, not proof of correctness — that is what the review is for.

## Where a fresh reviewer should spend time

1. **`claim` / `_payLeg` / `owed` accounting** — independent legs, rounding to zero, the owed-ledger withdrawal path.
2. **`_eval` and `_decodeEvalReturn`** — the 500k gas cap, exact-length decoding, payload ∈ {0,1}, zero padding.
3. **The two-leg pin check** — constructor codehash match, beacon `implementation()` staticcall, refusal of zero references; the flag must be unreachable by any other path.
4. **`terms` / `termsHash` binding** — what it does and (explicitly) does not prove about what the payer saw.
5. **EIP-3009 `receiveWithAuthorization`** — nonce handling, the front-run fix, replay protection ([`RESEARCH.md`](RESEARCH.md) §17–§19).
6. **Expiry, `MAX_LINK_AMOUNT_UNPINNED` caps, and the settleable checks' ordering.**

## Known limitations to review against

- **Not audited.** No external reviewer has seen this code.
- **No upgrade path.** Deliberate; a third bug means fix, redeploy (≈$0.006), repoint — the response executed twice already.
- **Two external transactions, both from users the author never onboarded; no stranger discovery or scale yet, unaudited contracts, fee by design not by market** — stated plainly in [`PRODUCT.md`](PRODUCT.md#business-reality-and-demand); operating limit: start small.
- The circuit *interface* is novel (TapeOut eval-on-chain); reviewers experienced with ERC-20 escrows should budget extra time for `_eval` and the pin semantics.

## For a prospective auditor

Scope above is ~1,510 nSLOC of dependency-free Solidity plus a 27-line interface. Everything needed to reproduce the evidence is in this repo at the stated commit; the two live contracts are verified on OKLink. If your scoping questions are not answered by [`DEPLOYMENTS.md`](DEPLOYMENTS.md), [`TECHNICAL.md`](TECHNICAL.md) or [`BUG-HISTORY.md`](BUG-HISTORY.md), open an issue on the repository.

*Vendor prices and timelines were market-researched on 2026-12-02 and are deliberately not stored here: quotes are negotiated case-by-case and change, and this file carries no vendor recommendation or endorsement.*
