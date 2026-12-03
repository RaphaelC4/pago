# Pago

**Send someone a link. Get paid in stablecoins. No account, no custody, nothing to freeze.**

*Pago is an invoice link on X Layer: the client pays with a free signature, the contract pays you exactly as fixed at creation, and the split rule is published as a 104-gate TapeOut circuit that anyone can read and re-run.*

**The problem.** Freelancers in Nigeria and similar markets are paid by clients abroad, and getting that money home is slow and costly: a bank wire is $25–45 in fees and 3–5 days with your bank details handed to a stranger; PayPal and Wise are weak in many countries and carry freeze risk; "just send me crypto" makes both sides pick the same chain, dodge wrong-network sends and understand gas.

**Who it's for.** Freelancers, developers, designers and small agencies in emerging markets (starting with Nigeria) who invoice foreign clients and already receive, or can receive, stablecoins — and their foreign clients, who should be able to pay without learning crypto.

**Try it:** [pago-nu.vercel.app](https://pago-nu.vercel.app/) — opens on **X Layer mainnet** (chain 196) by default; append `?chainId=1952` for testnet, where every token is labelled **MOCK**.

**Status (2026-12-03):** live on X Layer mainnet, contract verified, circuit 2 taped out. Demo: [video](https://youtu.be/rrMcJJy0RnA) · [circuit-2 demo invoice](https://pago-nu.vercel.app/xlayer.html?chainId=196&circuit=2#pay/pago-261202-c2demo01) · [first external invoice](https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-131956-va) · [referral invoice](https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-164234-nj). The full argument — problem, story, cost, business math, off-ramp, limits — is in [`docs/PRODUCT.md`](docs/PRODUCT.md); how the circuits, the pin check, the gasless path and the frontend work is in [`docs/TECHNICAL.md`](docs/TECHNICAL.md). This README is the map.

## Proven where

| Network | Circuit verdict | Payout actually changes |
|---|---|---|
| **X Layer mainnet** | **All inputs, free reads** — every vector of both circuits (Split3: 32,768; AmountAtLeast: 1,024) replays against the taped-out processor through unsigned, free `eth_call`s; a live run matched 32,768 of 32,768 | **Split3 rule live with real funds; AmountAtLeast reject live, accept not funded** — `pago-261203-splitdemo01`'s rule table paid two different wallets on mainnet (`usedRuleSplit=true`); `pago-261202-c2demo01` refused a real 0.1 USD₮0 claim and the default table paid; AmountAtLeast's accept side needs ≥500 USD₮0 ≈ $500, which was not spent |
| **X Layer testnet** | **Yes** — the real netlist bytes through the labelled stand-in, *not hardware* (TapeOut exists only on mainnet) | **Yes** — `pago-261201-212835-a` (500.00, at the threshold → rule table paid) vs `-b` (400.00 → default table paid) on identical `10/6/4` tables |
| **Mainnet fork** | **Yes** — the fork suites run the recorded references against live chain-196 state | **Yes** — `Circuit2Fork.t.sol` 4/4 and `ForkPin.t.sol` (499 → default, 500 → rule) against real mainnet state |

*Testnet's processor is a labelled stand-in, not hardware; the contract is not externally audited. Full mechanics: [`docs/TECHNICAL.md`](docs/TECHNICAL.md#why-a-circuit).*

## What Pago does for you

- **Send a link.** One transaction creates an invoice: amount, note, expiry, payout split.
- **They pay in one tap.** Stablecoins already in their wallet on X Layer. No account, no sign-up for either side.
- **Gasless option.** The payer signs once, for free — no OKB, no gas — and anyone may submit that signature.
- **The contract pays out exactly as fixed at creation.** 0.5% fee, rest to the payee. No admin key, no custody, no account Pago can freeze.
- **Splits are enforced, not promised.** Two payout tables are fixed at link creation; a taped-out circuit selects between them at claim time.
- **Anyone can re-prove the rule from the page.** *Prove the rules* replays every vector of the circuit in the browser against the live processor.
- **Receipts from the chain's own events.** PDF and CSV, built from what the claim transaction actually emitted.
- **Your money stays yours.** Pago never holds a balance; `claim` pays the split directly.

## Innovation: a payout rule anyone can verify on chain

*The circuits add public verifiability, not safety: the contract enforces the 100% sum on its own, so funds are protected with or without them.* Full mechanics: [`docs/TECHNICAL.md`](docs/TECHNICAL.md#why-a-circuit).

**Split3** is a TAP-02 netlist — 15 input bits, **104 NAND gates**, no latches — stating one rule: *three shares must add to 100%*. It is **built, not hand-encoded** (a half adder, a full adder, a compare), and **verified exhaustively**: all 2^15 = 32,768 inputs were run through the TAP-02 reference evaluator and must agree with the plain Solidity check `a + b + c == 20` (`contracts-evm/test/Split3.t.sol`, re-runnable with `forge test`). It is taped out on X Layer mainnet and callable by anyone; `eval()` returns the verdict the chain computed.

**AmountAtLeast** is circuit 2 (mainnet, 2026-12-02): 10 input bits carrying the credited amount, one output bit that is 1 exactly when it reaches 500 steps, **16 NAND gates**. It is the first rule here whose verdict changes **who gets paid** based on the payment itself.

**Live cases where a verdict changed who got paid.** On testnet, 2026-12-01, two links carried the *identical* rule table `10/6/4` and the same default: `pago-261201-212835-a` credited 500.00 — at the threshold — so the circuit passed and the **rule table paid** (payee 248.750000), while `pago-261201-212835-b` credited 400.00, under it, so the circuit rejected it and the **default table paid** (payee 398.000000). Same tables, different verdict, different payout; every delta sums to 0. On mainnet, `pago-261129-demo01` (`LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`) was the first claim where the Split3 rule table was selected — but its two tables named the payee in every seat, so the verdict never changed who received the money. That was fixed on circuit 2, 2026-12-02: [`pago-261202-c2demo01`](https://www.oklink.com/xlayer/tx/0xeb7fdf08abfcc15ca46807811ac3a88823d05f1d8050ce903ef95fc5f0ea9862) on the circuit-2 Pago (`0x5c464E4f…`) carried two tables sharing no address — default `20/0/0` to the fee wallet, rule `10/10/0` to the deployer and the payer — and credited 0.1 USD₮0, which is 0 steps against the taped 500, so the circuit refused and the **default table paid**: `LinkClaimed(payout 99500, fee 500, usedRuleSplit=false)`, both transfers to the fee wallet, both rule seats at 0, escrow empty. The accept side of that link was not exercised with real funds — both sides run in the fork suite against real mainnet state. On 2026-12-03 the gap `demo01` left closed on the public app's own contract: [`pago-261203-splitdemo01`](https://www.oklink.com/xlayer/tx/0xf4b4d0b2330c4dc709cfd938529bb0b3ca3b7faa645d1b06764a6998ec7d8d31) on `0xE0cB4eef…` carried tables sharing no address — default `20/0/0` → the fee wallet, rule `10/10/0` → the deployer 50% and the payer 50% — Split3 accepted it (this circuit judges only the shares, so the amount is irrelevant) and the claim paid the rule table: `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, 49,750 USD₮0 to each of two different wallets. Every case is read back from the chain, not asserted by us.

**Honest limits.** The circuit only *selects* between two tables fixed at creation — it can never invent a split, recipient or amount; the contract's own 100% sum check is the solvency guard either way. On **testnet the processor is a labelled stand-in**, not hardware: TapeOut exists only on mainnet, so `ProcessorStandIn.sol` runs the real netlist bytes through the evaluator proven bit-for-bit against a live mainnet processor. Mainnet's Pago still runs Split3 as circuit 1 — the pay card says `Amount rule` or `Split3 rule` per network, never the other network's rule. And the contract is **not externally audited**.

## For judges: where each criterion is

| Criterion | Where to look |
|---|---|
| **Problem & user** | [`docs/PRODUCT.md`](docs/PRODUCT.md#the-problem) — the routes people actually hit, grounded in six dated public posts; who Pago is for; [Ada's story](docs/PRODUCT.md#the-story-who-pago-is-for) with the same flow settled on mainnet |
| **Solution** | [`docs/PRODUCT.md`](docs/PRODUCT.md#the-solution) — create → pay → payout, 0.5% flat, [why not the alternatives](docs/PRODUCT.md#the-solution), and a [head-to-head against crypto payment-link tools](docs/PRODUCT.md#head-to-head-crypto-payment-links) |
| **Unit economics** | [`docs/PRODUCT.md`](docs/PRODUCT.md#cost-and-market-context) — cost to receive $400 vs PayPal/Wise/wire; fee-vs-volume table; [demand evidence](docs/PRODUCT.md#business-reality-and-demand) (two external users tested it, unprompted by the author in the second case — stated plainly) |
| **TapeOut / hardware** | [`docs/TECHNICAL.md`](docs/TECHNICAL.md#why-a-circuit) — netlists, exhaustive verification, mainnet tape-out receipts (`docs/tier2-mainnet-*.json`), costs ([`docs/RESEARCH.md`](docs/RESEARCH.md) §14, §19) |
| **X Layer integration** | [`docs/TECHNICAL.md`](docs/TECHNICAL.md#payer-paths-and-gasless-payments) — EIP-3009 gasless path on USD₮0/USDG with its mainnet receipts, contract + addresses below |
| **Working product** | [pago-nu.vercel.app](https://pago-nu.vercel.app/) — create, share, pay, claim, cancel, ledger, prove; [how to use it step by step](docs/PRODUCT.md#how-to-use) |
| **Security & verification** | [`docs/TECHNICAL.md`](docs/TECHNICAL.md#security) + [`docs/BUG-HISTORY.md`](docs/BUG-HISTORY.md) — the two bugs found after launch, each with its fix; `evaluatorPinned()` explained in [`docs/TECHNICAL.md`](docs/TECHNICAL.md#how-the-beacon-address-is-bound) |

## Contracts and networks

| Network | Pago | Processor | Token | Status |
|---|---|---|---|---|
| **X Layer mainnet** (196) | [`0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`](https://www.oklink.com/xlayer/address/0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0) (verified) | [`0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4`](https://www.oklink.com/xlayer/address/0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4) | USD₮0 `0x779Ded0c…3736`, USDG `0x4ae46a50…2dc8` | **live** — the public app's contract; judges **circuit 1 (Split3)** |
| **X Layer mainnet — circuit 2** (196) | [`0x5c464E4f392187035B380445663c7C0cdB94D4C9`](https://www.oklink.com/xlayer/address/0x5c464E4f392187035B380445663c7C0cdB94D4C9) (verified) | [`0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4`](https://www.oklink.com/xlayer/address/0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4) (the same processor) | USD₮0 `0x779Ded0c…3736`, USDG `0x4ae46a50…2dc8` | **live** — a **separate** deployment; judges **circuit 2 (AmountAtLeast)** · [demo invoice →](https://pago-nu.vercel.app/xlayer.html?chainId=196&circuit=2#pay/pago-261202-c2demo01) |
| **X Layer testnet** (1952) | [`0x51758C07fCe03F75F767B0AD7d279de2334e8396`](https://www.oklink.com/xlayer-test/address/0x51758C07fCe03F75F767B0AD7d279de2334e8396) | stand-in `0x70B5…2938` | pUSD — **MOCK** | testnet: AmountAtLeast is circuit 2 here |

- **Verify the pin yourself** (mainnet): `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "evaluatorPinned()(bool)" --rpc-url https://rpc.xlayer.tech` → `true`; the circuit-2 Pago `0x5c464E4f392187035B380445663c7C0cdB94D4C9` answers `true` the same way (both read 2026-12-02). Testnet answers `true` against its stand-in, which is why the page says the testnet pin reference is the **MOCK** stand-in; the page never shows a bare "pinned".
- **Every mainnet amount in this repo's demos is 0.1 USD₮0**, and every testnet amount is MOCK pUSD. The contract, its source, the deploy records and all receipts are in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) and [`docs/RESEARCH.md`](docs/RESEARCH.md).
- **The repo source and the explorer agree — for both mainnet contracts.** `contracts-evm/src/Pago.sol` is exactly what OKLink now publishes for the circuit-2 Pago `0x5c464E4f…` ("Contract source code verified", 2026-12-02; three pre-submit proofs recorded in [`verify-oklink/SUBMIT-circuit2.md`](contracts-evm/verify-oklink/SUBMIT-circuit2.md)). The page's pointer `0xE0cB4eef…` judges circuit 1, and its exact build is frozen and verified as [`verify-oklink/Pago-receive.*`](contracts-evm/verify-oklink/SUBMIT-receive.md) — so a reader comparing source to explorer is comparing the right file either way.

## Circuit 2 demo

**Circuit 2 is taped out on X Layer mainnet, and a separate mainnet Pago deployment uses it.** That deployment is *not* the contract the public app points at — the distinction is deliberate and the two are never mixed.

| | |
|---|---|
| **Contract** — verified source on OKLink, 2026-12-02 | [`0x5c464E4f392187035B380445663c7C0cdB94D4C9`](https://www.oklink.com/xlayer/address/0x5c464E4f392187035B380445663c7C0cdB94D4C9) — pinned to **circuit 2 (AmountAtLeast)** |
| **Demo invoice** — opens the app's *Circuit 2 demo* route | [`pago-261202-c2demo01`](https://pago-nu.vercel.app/xlayer.html?chainId=196&circuit=2#pay/pago-261202-c2demo01) |
| **Claim transaction** — shows the claim and both transfers | [`0xeb7fdf08…e9862`](https://www.oklink.com/xlayer/tx/0xeb7fdf08abfcc15ca46807811ac3a88823d05f1d8050ce903ef95fc5f0ea9862) |
| **Processor** — one contract hosts both circuits | [`0xDd6BB6f…c2f4`](https://www.oklink.com/xlayer/address/0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4) |

The same route is reachable from the app itself: the payment page's header carries a **Circuit 2 demo** button. It appears on mainnet only — hidden while testnet is selected, because the demo names a mainnet contract and testnet's own circuit 2 is the MOCK stand-in — and it lives on the payment page rather than the landing header.

### Which app link and which contract use which circuit

| Where | Contract | Circuit |
|---|---|---|
| **Public app** — [pago-nu.vercel.app](https://pago-nu.vercel.app/) (default route) | [`0xE0cB4eef…eDC0`](https://www.oklink.com/xlayer/address/0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0) | **circuit 1 — Split3**; the pay card says `Split3 rule` |
| **Circuit 2 demo route** — `xlayer.html?chainId=196&circuit=2` | [`0x5c464E4f…D4C9`](https://www.oklink.com/xlayer/address/0x5c464E4f392187035B380445663c7C0cdB94D4C9) | **circuit 2 — AmountAtLeast**; the pay card says `Amount rule` |
| **Testnet** — `?chainId=1952` | [`0x51758C07…8396`](https://www.oklink.com/xlayer-test/address/0x51758C07fCe03F75F767B0AD7d279de2334e8396) | **circuit 2 — AmountAtLeast** against the labelled **MOCK** stand-in |

The public app's pointer was not migrated: `frontend/config.js` still names the circuit-1 Pago for chain 196, and circuit 2 is selected only by the explicit `circuit=2` query parameter.

### Both verdicts — and which one carries real mainnet money

- **Rejected — exercised with real mainnet funds.** `pago-261202-c2demo01` paid **0.1 USD₮0** = 0 whole-token steps, under the taped threshold of 500, so the circuit refused it: `LinkClaimed(…, 99500, 500, false)` and the **default table `20/0/0`** paid — 99,500 to the fee wallet plus a 500 fee, **neither rule seat received a single unit**. Claim tx above; the full six-transaction run is in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md#mainnet--circuit-2-demo-payment-2026-12-02).
- **Accepted — NOT exercised with real mainnet funds (this circuit).** At or above 500 USD₮0 the circuit passes and the **rule table `10/10/0`** pays instead. That needs ≥500 USD₮0 ≈ $500, which this demo did not spend. The evidence is the testnet pair `pago-261201-212835-a` (500.00 → rule table paid, payee 248.75) against `pago-261201-212835-b` (400.00 → default paid, payee 398.00) on identical `10/6/4` tables, plus [`Circuit2Fork.t.sol`](contracts-evm/test/Circuit2Fork.t.sol) — 4/4 against real mainnet state. *(Split3's accept path is a different circuit and **was** exercised with real mainnet funds on 2026-12-03: [`pago-261203-splitdemo01`](https://www.oklink.com/xlayer/tx/0xf4b4d0b2330c4dc709cfd938529bb0b3ca3b7faa645d1b06764a6998ec7d8d31), `usedRuleSplit=true` — see [Live cases](#live-cases-where-a-verdict-changed-who-got-paid).)*

The full record for both contracts — deploy txs, tables, read-backs and cost — is in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md).

## Payer paths

| Step | Sent by | Gas paid by |
|---|---|---|
| Create the link | the payee's wallet | the payee |
| Sign the authorization | nobody (a signature) | **nobody: no gas, no OKB** |
| Submit the authorization | payee, payer, or any account | whoever sends that transaction |
| `claim` / *Release* | anyone | the caller, who never keeps any of the money |
| Fallback `approve` + `pay` | the payer | the payer, two transactions |

No relay service, no hot wallet, no keeper: every submission is a manual transaction by an account holding OKB. Details and failure modes: [`docs/TECHNICAL.md`](docs/TECHNICAL.md#payer-paths-and-gasless-payments).

## Security fixes found after launch

Two bugs, each with its own write-up, fix and test — a gasless selector bug that would have reverted every gasless payment, and a signature front-run that could have debited a payer while leaving the link unpaid. Full list: [`docs/BUG-HISTORY.md`](docs/BUG-HISTORY.md). The properties the tests now assert are in [`docs/TECHNICAL.md`](docs/TECHNICAL.md#security).

**Why there is no upgrade path — and what a third bug would touch.** The immutability is deliberate: with no admin key, no proxy and no pause switch, nobody — including the team — can change a deployed contract's rules or reach funds after they leave `pay`; an upgradeable escrow would trade contract-bug risk for key risk. What a bug could affect is bounded by the mechanics: the contract holds a payment only between `pay` and `claim`, holds no standing approvals, and pays only the two tables fixed at creation. If a third bug is found, the response is the one already executed twice — fix, redeploy (≈$0.006), one pointer in `config.js`, a fresh record in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) — and both times it was caught by this repo's tests before any user funds were affected. Until an external audit exists, the operating limit stays as [`docs/PRODUCT.md`](docs/PRODUCT.md#cost-and-market-context) puts it: **start small**.

## Tests

```powershell
node frontend/test/abi.test.mjs        # ABI codec vs cast and live-chain vectors
node frontend/test/gasless.test.mjs    # EIP-3009 shape + byte-exact mainnet replay
node frontend/test/payout.test.mjs     # receipt + CSV from real claim logs
node frontend/test/receipt.test.mjs    # PDF bytes and the pay card's wiring
node frontend/test/tap02.test.mjs      # TAP-02 simulator, 32,768-vector sweep
node frontend/test/prove.test.mjs      # prove transport + every refusal path
```

```powershell
cd contracts-evm
$env:XLAYER_RPC = "https://rpc.xlayer.tech"; forge test    # full suite, live RPC reads
```

```powershell
cd e2e
npm install --no-audit --no-fund
npx playwright install chromium
npx playwright test --project=smoke    # browser smoke, fully mocked
```

CI runs the syntax checks and the six frontend suites on every PR (`.github/workflows/ci.yml`); the browser smoke runs in `.github/workflows/e2e-smoke.yml`. The live testnet layer is manual-only (`e2e/TESTNET.md`).

## The frontend

Static, buildless, no bundler and no npm dependency: `frontend/pago-onboarding.html` (landing, create, ledger) and `frontend/xlayer.html` (the pay card and prove view), driven by `frontend/xlayer.js`, `frontend/abi.js` (a hand-rolled ABI codec), `frontend/payout.js`, `frontend/receipt.js`, `frontend/gasless.js`, `frontend/prove.js` and `frontend/tap02.js`. Reads are unsigned `eth_call`s with endpoint failover; writes go through an injected wallet. Design notes: [`docs/TECHNICAL.md`](docs/TECHNICAL.md#the-frontend) and [`docs/FRONTEND-HANDOFF.md`](docs/FRONTEND-HANDOFF.md).

## Development and deploy

```powershell
cd frontend
python -m http.server 8321          # http://localhost:8321/pago-onboarding.html
```

Deploy: `npx vercel deploy --prod --yes` from `frontend/`. The site is static — there is no build step, and that is deliberate. Mainnet actions are gated by the exact phrases in [`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md); nothing in this repo holds a key (`.env` is gitignored and must never be committed).

## Hackathon diff

For TapeOut 2026: the Pago port to X Layer (`contracts-evm/`), the two circuits and their exhaustive verification, the gasless payer path, the on-page proof runner, and this documentation set. The pre-X-Layer Paylink build — NEAR contract, Workers, keeper, Tidepool rail and their tests — lives on the `legacy/paylink` branch.

## Documentation map

| Doc | What it holds |
|---|---|
| [`docs/PRODUCT.md`](docs/PRODUCT.md) | The product case: problem, grounding posts, story, cost, business reality, off-ramp, how to use, limits |
| [`docs/TECHNICAL.md`](docs/TECHNICAL.md) | How it works: circuits, beacon binding, payer paths, prove, security, frontend |
| [`docs/RESEARCH.md`](docs/RESEARCH.md) | Build record: measurements, receipts, probes, fork reproductions (§14, §17–§19, §22, §27) |
| [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) | Every deployment, verification and tape-out, with dates and addresses |
| [`docs/BUG-HISTORY.md`](docs/BUG-HISTORY.md) | The two bugs found after launch and their fixes |
| [`docs/AUDIT-PACKAGE.md`](docs/AUDIT-PACKAGE.md) | Scope, evidence and reproduction instructions for a future external auditor — no audit has been performed |
| [`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md) | The mainnet approval phrases and the run discipline |
| [`docs/FRONTEND-HANDOFF.md`](docs/FRONTEND-HANDOFF.md) | Frontend conventions and the handoff notes |
