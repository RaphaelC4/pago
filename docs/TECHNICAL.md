# Pago — how it works

*The technical depth behind the README: the circuits and the pin check,
the gasless payer path, what "prove it yourself" actually runs, the
security properties the tests assert, and the frontend's design. The
build record and every on-chain receipt live in [RESEARCH.md](RESEARCH.md)
and [DEPLOYMENTS.md](DEPLOYMENTS.md); the product case is in
[PRODUCT.md](PRODUCT.md).*

## Why a circuit

*The circuits add public verifiability, not safety: the contract enforces the 100% sum on its own, so funds are protected with or without them.*

A three-way split is a rule: *the three shares must add up to 100%*. Normally that lives in contract code and the reader must trust it. **Split3** (`contracts-evm/src/circuits/Split3.sol`) states the same rule as published hardware instead:

- A **TAP-02 netlist**: 15 input bits (three 5-bit shares in 5% steps, `20 = 100%`), one output bit, **104 NAND gates**, no latches, no external references.
- **Built, not hand-encoded:** `netlist()` assembles it from a half adder, a full adder and a compare, so the bytes can be read next to the arithmetic.
- **Verified exhaustively:** all 2^15 = 32,768 input vectors are run through the TAP-02 reference evaluator in `test/Split3.t.sol` and must agree with `Split3.holds(a, b, c)`, a plain `a + b + c == 20`. Two independent implementations agree on every possible input, and anyone can re-run it with `forge test`.
- **Taped out and callable:** anyone can call `eval()` on X Layer and get the verdict computed by the chain, and read the netlist and count the gates. No oracle, no privileged reader, no admin who can relax the rule without visibly different code.

**The second rule: AmountAtLeast.** Split3 proves the pattern; `AmountAtLeast` (`contracts-evm/src/circuits/AmountAtLeast.sol`) asks a different question — *did the payment reach the threshold?* — and is the first circuit here whose verdict changes **who gets paid** based on the payment itself:

- A **TAP-02 netlist**: 10 input bits carrying the credited amount in steps of 1e6 (1 step = 1 unit of the 6-decimal tokens), one output bit that is 1 exactly when the amount reaches **500 steps**, **16 NAND gates**, no latches, no external references.
- **Derived, not trusted:** Pago derives the inputs from its own state (`steps = paidAmount / AMOUNT_STEP`, clamped to the ten-bit field) and keeps its own 100% sum check as the solvency guard — the circuit only selects between the two tables fixed at creation, exactly like Split3.
- **Verified exhaustively:** all 2^10 = 1,024 input vectors must agree with `AmountAtLeast.holds` (a plain `steps >= 500`) in `test/AmountAtLeast.t.sol`, and the browser re-runs the same sweep against the served netlist bytes.
- **Live on testnet as circuit id 2** (deployed 2026-12-01, [`DEPLOYMENTS.md`](DEPLOYMENTS.md)): every testnet link is judged by it, and on 2026-12-01 its verdict alone decided between two links carrying identical tables (500.00 passed → rule table paid; 400.00 → default table paid). **Taped out as circuit 2 on mainnet** on 2026-12-02 — both circuits now sit on the mainnet processor — but **mainnet's Pago still runs Split3 as circuit 1**, and the page never implies otherwise (the pay card says `Amount rule` or `Split3 rule` per network, never the other network's rule).

**Why this rule.** Split3 is deliberately the smallest rule that could be taped out — a minimal, exhaustively verified proof of the pattern (the two live cases where a verdict changed who got paid, with their caveats, are under [Innovation](../README.md#innovation-a-payout-rule-anyone-can-verify-on-chain)). A rule earns input bits only if it (1) decides money, (2) stays fully enumerable so the exhaustive proof holds, and (3) does not re-check what the contract already enforces elsewhere (the 100% sum, expiry, fixed fields — the amount threshold AmountAtLeast judges is enforced nowhere else in the contract, which is exactly why it qualifies as a circuit). Richer rules are on **mainnet hardware** now (AmountAtLeast taped out as circuit 2 on 2026-12-02), but a mainnet *Pago judging one* is future work: `circuitId`, beacon, implementation and both codehash references are immutable constructor inputs there, so judging by a different netlist means a new deployment — which is what the 2026-12-01 testnet redeploy did to bring AmountAtLeast live as circuit 2 on testnet.

**How Pago calls it.** Every link carries two split tables fixed at creation: a *default* (must pay exactly 100%, no setter) and a *rule* candidate. At `claim`, the contract derives the inputs from its own state and makes a strict, gas-limited `staticcall`. The single output bit only **selects** between the two stored tables; a rule can never invent a split, recipient or amount.

**`evaluatorPinned()`** is a live view, not a deploy-time constant. On every call it checks (1) the processor's `extcodehash` equals the recorded TapeOut shell hash, then (2) the beacon's `implementation()` equals the stored implementation address and that address's `extcodehash` equals the recorded implementation hash. `claim` runs it in the paying transaction (failing means the default table applies) and `createLink` runs it too (while it fails, new links are capped at `MAX_LINK_AMOUNT_UNPINNED[token]`).

- **A passing check proves,** at that moment: the shell code is the recorded byte sequence, and the beacon reports the recorded implementation address whose code is the recorded byte sequence.
- **It does not prove:** the proxy's delegation binding (verified offline by disassembly), that a future change cannot happen (only that any change is visible to the next read), or anything about what the payer's screen showed.
- **Probe result (RESEARCH §18):** the recorded implementation has no proxy layer, no upgrade selectors, zero EIP-1967 slots, no `DELEGATECALL`, no `SELFDESTRUCT`; the beacon's upgrade path is owner-gated with `owner() = 0` (frozen).

**Every failure lands in the same place.** A reverting processor, gas exhaustion, a short or long return, dirty padding, a payload byte outside `{0,1}`, a verdict the contract's own sum disagrees with, a failing pin check, a recipient whose transfer fails: each has its own handling and all bottom out at the default table fixed at creation, or the recipient's own withdrawable entry. The only ways `claim` reverts are "link not found" and "link is not paid". Fail-closed does not claim Split3 is correct; it holds even if Split3, its processor, or the chain around them are not.

**On testnet the processor is a labelled stand-in, not hardware.** TapeOut exists only on X Layer mainnet (no factory code on chain 1952, probe in [§17](RESEARCH.md)), so `test/mocks/ProcessorStandIn.sol` runs the **real Split3 and AmountAtLeast netlist bytes** (circuit ids 1 and 2, `nextId()==3`) through the same TAP-02 evaluator that was proven bit-for-bit against a live mainnet processor.

**Split3 is taped out on mainnet.** The full Tier-2 chain ran as real transactions on chain 196: BEM fee → processor creation → mint → `tapeout(Split3)` → Pago deployed against the recorded references, with the codehash predicted before the send and asserted after. Receipts: `docs/tier2-mainnet-*.json`; run log: `docs/tier2-mainnet-run.log`; costs: [§14](RESEARCH.md) (measured quote **$1.74** on 2026-11-20). Reproducible on a live fork: [§19](RESEARCH.md).

**The processor is our own, on purpose.** Tapeing out onto a third-party processor is cheaper, but the processor owner controls minting, transistor cost and its rules. Our own processor keeps that control with the deployer; its shell differs from official CPU #340 only in the 32-byte IPFS metadata, so the recorded beacon and implementation references carry over and only the shell hash is per-deploy.

## How the beacon address is bound

`evaluatorPinned()`'s leg 2 asks a beacon for its `implementation()`. **That beacon address is a constructor argument** (`circuitBeacon`, readable on the contract). Pago cannot read another account's storage or parse bytecode on-chain, so the link between that argument and the real processor shell is established **offline, by disassembling the shell**. It is **not** "fully verified on-chain", and nothing here claims it is.

What *is* verified on-chain on every read: leg 1, the processor's `extcodehash` equals the recorded shell hash; leg 2, the configured beacon still reports the stored implementation address, whose code still hashes to the recorded implementation hash. `claim` re-runs both in the paying transaction.

Verify it yourself on X Layer mainnet (every value below was re-read live while rewriting this README):

1. `cast code 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 --rpc-url https://rpc.xlayer.tech` — the processor this Pago pins: a 295-byte beacon-proxy shell.
2. `cast keccak $(cast code 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 --rpc-url https://rpc.xlayer.tech)` → `0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545`, and `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "expectedProcessorCodehash()(bytes32)" --rpc-url https://rpc.xlayer.tech` must return that same value — that equality is leg 1. Inside the shell, exactly one `PUSH32` carries the beacon address `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C`, and `cast storage 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50 --rpc-url https://rpc.xlayer.tech` (the EIP-1967 beacon slot) reads the same address.
3. `cast call 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C "implementation()(address)" --rpc-url https://rpc.xlayer.tech` → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`.
4. `cast keccak $(cast code 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2 --rpc-url https://rpc.xlayer.tech)` → `0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30`, and `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "expectedImplementationCodehash()(bytes32)" --rpc-url https://rpc.xlayer.tech` must return that same value — leg 2's stored reference.
5. `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "circuitBeacon()(address)" --rpc-url https://rpc.xlayer.tech` must return `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` — the address found inside the shell in step 2, so the configured beacon and the shell's hard-bound one agree. (The superseded `0x2fC4180d…7D3e` returns the same.)

**What the disassembly example was.** [RESEARCH.md §18](RESEARCH.md) disassembled official CPU #340 (`0x9de448A1CE9537d24199B3b5355239d73aA6F591`, shell hash `0x57aa306f…17d5`) because it was written before any Pago existed. The processor in step 1 is our own, built in the same shape: the two shell bytecodes are identical except the 32-byte IPFS metadata digest (re-checked live while rewriting this README), which is why ours carries its own shell hash `0x8c799a18…`. `ForkPin.t.sol` runs these references against a local fork of chain 196.

## Payer paths and gasless payments

- **Ordinary:** `pay(linkId, amount, expectedTermsHash)` after an `approve`. Two transactions, both from the payer.
- **Gasless:** the payer signs an EIP-3009 `receiveWithAuthorization` off-chain (no gas, no approval, no OKB) and **any account submits it to Pago and pays that gas**. The nonce derives from `(linkKey, payer)`, so one authorization can never pay two links. The token accepts a receive only from its recipient (Pago), so nobody who sees the signature can spend it.
- **No relay service exists.** There is no hot wallet, keeper or hosted service: every submission is a manual transaction by an account holding OKB. Creating a link is an ordinary transaction the creator pays for.

**Who pays gas**

| Step | Sent by | Gas paid by |
|---|---|---|
| Create the link | the payee's wallet | the payee |
| Sign the authorization | nobody (a signature) | **nobody: no gas, no OKB** |
| Submit the authorization | payee, payer, or any account | whoever sends that transaction |
| `claim` / *Release* | anyone | the caller, who never keeps any of the money |
| Fallback `approve` + `pay` | the payer | the payer, two transactions |

**Gasless evidence (mainnet)**

- **Current contract, 2026-11-29** ([RESEARCH §27](RESEARCH.md)): create `0xbfb33c65…11a3`, gasless pay `0xff17555c…97b3`, claim `0x275f6dd9…47ec`. `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.0025, payer spent zero OKB.
- **Predecessor, 2026-11-25** ([§22](RESEARCH.md)): create `0x9e38d977…f755a`, gasless pay `0x0cb7a79a…11f6`, claim `0x8eb3a165…0d45`. `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.002. The payee sent all three transactions for 0.000025276341263817 OKB; the payer's cost was exactly 0.
- **Browser click-through on mainnet:** create `0xf13b6e11…7081d`, relay submit `0xda916130…fd51d`, claim `0xa96fbfa3…313911`, each status 1 and indexed on OKLink.
- The encoder behind the *Sign payment authorization* button replays the settled mainnet payment byte for byte ([`frontend/test/gasless.test.mjs`](../frontend/test/gasless.test.mjs)).

**What the payer does on the page**

1. Open the link in a wallet on the right chain holding at least the invoice amount. The signature is only offered while the balance covers it.
2. Press *Sign payment authorization*. No transaction, approval, gas or OKB.
3. Press *Submit signed payment* (that account pays gas) or *Copy authorization* to hand the JSON to any account with OKB.
4. The status moves `Open → Paid`. Anyone can press *Release* (or call `claim`) to pay out the split plus the 0.5% fee.

**If something fails, nothing is lost.** The signature is off-chain data. A refused or reverted submission moves no tokens and leaves the link as it was; the submitter loses at most that transaction's gas. The page keeps the draft until a successful payment, *Discard signature*, or a switch of account or link. If signing fails, fall back to `approve` + `pay`: same contract, same fee, same result.

## Prove it yourself

Split3's exhaustive verification is not locked inside the test suite: the page re-runs it, in front of you, against the live processor.

Open `xlayer.html#prove/<linkId>` — or press **Prove the rules** on any pay card — and the card first states exactly what is about to be tested: the link id, the full processor address, the circuit id and its shape, the link's stored netlist hash, and the keccak of the processor's own netlist recomputed **on chain** by `Pago.linkKeyOf` and compared against it. The processor's address is a link to its **OKX/OKLink** page, so anyone can read the same address in the explorer; the live `evaluatorPinned()` verdict is shown in the contract's own words; and the circuit is labelled honestly — `Split3 · combinational` or `AmountAtLeast · combinational` (whichever one the link's network actually runs), or `sequential circuit`, which is refused rather than enumerated.

Then, on one button press, it replays every vector:

1. the browser decodes and simulates the netlist with `frontend/tap02.js` — a TAP-02 implementation validated against the protocol's published test vectors — while the chain answers the same inputs through `eval()` on the processor;
2. the vectors are batched through Multicall3: 100 evaluations per `eth_call`, 10 calls per JSON-RPC round trip, 1,000 vectors per round trip — about 33 round trips for a full 32,768-vector run;
3. every answer is compared with the processor's, and the card states the result exactly as far as the evidence went.

**The verdict, verbatim.** A completed run says *"32,768 of 32,768 transitions match on X Layer mainnet."* A stopped run says *"Stopped after X of Y"* and claims nothing about the vectors it never reached. A sequential circuit is refused with its own reason instead of a partial answer (and a `step()` ABI that will not answer is refused by name: *sequential circuit — step() ABI not confirmed; refusing to guess*); more than 20 input bits is refused with the size named, because enumerating 2^20 vectors against a public endpoint is a denial of service, not a proof; a pin check that fails is printed as *"processor pin currently failed – default split would be used"* without blocking the run; a netlist whose keccak differs from the link's is flagged as a finding.

**It ran, live, on 2026-11-29** against the demo link `pago-261129-demo01`: **32,768 of 32,768 transitions match, 0 disagreements**, 33 round trips in 284s, with the keccak check, the browser/chain shape cross-check and `evaluatorPinned()` all true. Nothing is signed and nothing is written at any point — unsigned `eth_call`s only, so it works with no wallet at all. The simulator is tested against the official TAP-02 vectors plus Split3's own 32,768-vector sweep (`frontend/test/tap02.test.mjs`, 342 assertions), and the transport and every refusal path are covered by `frontend/test/prove.test.mjs` (98 — including AmountAtLeast's full 1,024-vector sweep against the chain-recorded netlist fixture, whose keccak is re-checked against the config's recorded hash by a `cast keccak`-verified implementation).

## Security

The tests assert each property below.

- **Funds move only per what the contract computed from its own on-chain state,** or per one of the two split tables fixed at link creation. No function accepts a recipient or amount the contract did not derive itself.
- **`claim(linkId)` takes no result arguments, is callable by anyone, and pays only the selected table's recipients and the fee account, never the caller.**
- **Payers consent to the on-chain terms.** `pay` and `payWithAuthorization` take `expectedTermsHash` and revert on mismatch; `terms(linkId)` is the canonical byte string of everything immutable on the link. This binds the payer to what is *recorded on-chain*, not to what their screen displayed.
- **A failing recipient never blocks the others.** Each payout leg is an independent transfer; a failed leg becomes `owed[recipient][token]`, withdrawable only by that recipient, while the rest (fee included) pay in the same transaction.
- **The evaluator is never trusted blindly.** Any anomaly falls back to the default table; while `evaluatorPinned()` is false (re-checked at every claim and link creation), links are capped at `MAX_LINK_AMOUNT_UNPINNED[token]`.
- **The payee cannot settle their own link,** on either payer path.
- **An EIP-3009 signature is bound to exactly one link** via its `(linkKey, payer)` nonce; a link can only be paid once.
- **A rejected payment moves nothing.** Every guard runs before the token transfer. (The one historical exception, the signature front-run, is closed by `receiveWithAuthorization`.)
- **Allowlist and expected decimals are fixed at construction;** the deploy script aborts on a `decimals()` mismatch and the contract never reads `decimals()` at runtime.
- **No always-on amount cap.** `MAX_LINK_AMOUNT_UNPINNED[token]` applies only while `evaluatorPinned()` reads false; on this deployment it passes, so links are uncapped. An always-on cap would be a contract change, and the source is frozen at this build.
- **Token-issuer risk (not Pago's):** Pago has no account to freeze and no admin, but stablecoin issuers can generally blacklist addresses at the token level.

## The frontend

`frontend/xlayer.html` (+ `xlayer.js`), live at [pago-nu.vercel.app](https://pago-nu.vercel.app/).

- **Buildless on purpose:** no bundler, no npm dependency, no vendored ethers. Calldata is encoded by `frontend/abi.js`, a hand-rolled ABI codec whose selectors came from `cast sig` and were cross-checked against deployed bytecode.
- **Reads need no wallet:** fee, allowlist, ledger, invoice state, balance, allowance and chain clock are unsigned `eth_call`s with endpoint failover.
- **The circuit can be re-proved from the page, by anyone:** `#prove/<linkId>` — also reached by the pay card's *Prove the rules* — replays every vector of the link's circuit in a TAP-02 simulator in the browser and compares each answer with the live processor, over unsigned `eth_call`s batched through Multicall3. Read-only end to end, no wallet, started only by its own button (opening the URL does the pre-read, not the run), and the verdict says only what that run saw — [Prove it yourself](#prove-it-yourself).
- **Writes go through an injected wallet** (MetaMask, OKX Wallet…): create → share card with QR → approve → pay → claim → cancel, plus a ledger with stats and filters. Contract rules are mirrored: 1–280-byte note, expiry in *chain* time, a `linkExists` check before anything is signed, the payee refused their own link with an explanation, and no approve/pay button while the balance is short.
- **MOCK tokens are labelled `MOCK` everywhere;** the mainnet build shows USD₮0 and USDG only.
- **The pay card reads like an invoice** in the same order in every state: payee and status, amount, note, then the invoice table (amount, 0.5% fee, link id, created, expires), then actions (*Sign payment authorization*, *Submit signed payment*, *Claim*). One-recipient links show a plain destination sentence and tuck the rule card into a collapsed **Payment details** disclosure; split links keep it open. Claimed links show the payout from the claim's own events.
- **Built for phones:** `width=device-width` viewport, a 480px card with fluid padding and amount size, tightened layout at ≤560px, 44px+ tap targets, wrapping addresses, native share sheet with clipboard fallback, `prefers-reduced-motion` support.
