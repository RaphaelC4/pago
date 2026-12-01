# Pago

**Send someone a link. Get paid in stablecoins. No account, no custody, nothing to freeze.**

*Pago is an invoice link on X Layer: the client pays with a free signature, the contract pays you exactly as fixed at creation, and the split rule is published as a 104-gate TapeOut circuit that anyone can read and re-run.*

**The problem.** Freelancers in Nigeria and similar markets are paid by clients abroad, and getting that money home is slow and costly. A bank wire is $25–45 in fees and 3–5 days, with your bank details handed to a stranger. PayPal and Wise are weak in many countries and carry freeze risk. "Just send me crypto" makes both sides pick the same chain, dodge wrong-network sends and understand gas — a language neither of them signed up to speak.

**Who it's for.** Freelancers, developers, designers and small agencies in emerging markets (starting with Nigeria) who invoice foreign clients and already receive, or can receive, stablecoins — and their foreign clients, who should be able to pay without learning crypto.

**Try it:** [pago-nu.vercel.app](https://pago-nu.vercel.app/) — mainnet: append `?chainId=196`; the default view is testnet, labelled `MOCK` everywhere. **Demo video (2:41):** [youtu.be/fVROnTbm_CA](https://youtu.be/fVROnTbm_CA)

**Open a real, settled invoice:** [`pago-261129-demo01` on X Layer mainnet](https://pago-nu.vercel.app/xlayer.html?chainId=196#pay/pago-261129-demo01) — 0.1 USD₮0, paid gasless by a payer holding zero OKB, claimed, with the receipt rendered from the claim transaction's own events.

**A payer with no OKB?** They sign a payment authorization off-chain — no gas, no approval, no OKB. Any account holding OKB submits it, the token accepts it only from the contract itself, so nobody who sees the signature can spend it, and then anyone presses *Release*. Full walkthrough: [Payer paths and gasless payments](#payer-paths-and-gasless-payments).

| | |
|---|---|
| **Network** | X Layer mainnet (chain 196), testnet mirror (chain 1952) |
| **Live contract** | [`0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`](https://www.oklink.com/x-layer/evm/address/0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0), source verified on OKLink · deploy history in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) |
| **Built for** | X Layer TapeOut Accelerate (Oct 16 – Dec 7 2026) · MIT |

> **Status:** live on X Layer mainnet. Real 0.1 USD₮0 gasless payments settled on 2026-11-29 (current contract) and 2026-11-25 (predecessor); the payer paid zero OKB both times. 150+ tests (unit, fuzz, invariant, mainnet-fork). Reviewed and tested by the author, **not externally audited**: start with small amounts.

---

## The problem

| Route | What it costs |
|---|---|
| Bank wire | $25–45 in fees, 3–5 days, bank details shared with a stranger |
| PayPal / Wise | Poor support from many countries, freeze risk, still not instant |
| "Just send me crypto" | Both sides must pick the same chain, avoid wrong-network sends, and understand gas |

Every route forces one side to learn the other side's world.

### What people actually hit

That table makes claims about other people's products, so here is the grounding: six public posts covering each row, read on 2026-11-30. They are individual accounts, not a survey — we use them because they are specific, dated and clickable, not because they are typical.

**PayPal, holding a finished job:**

> "PayPal Locked My Freelance Payment, Refusing to Release $428.41 – Despite Full Proof of Delivery, FIRA, and Client Confirmation."

[r/paypal, 19 July 2025](https://www.reddit.com/r/paypal/comments/1m3wwrc/paypal_locked_my_freelance_payment_refusing_to/)

**PayPal, holding a completed invoice:**

> "PayPal holds my funds for around $1000 for 180 days."

[r/freelanceWriters, 10 October 2023](https://www.reddit.com/r/freelanceWriters/comments/174rgwz/paypal_holds_my_funds_for_around_1000_for_180_days/)

**A wire that does not arrive:**

> "TD wire transfer still not received after 10 days"

[r/tdbank, 6 July 2026](https://www.reddit.com/r/tdbank/comments/1uonys0/td_wire_transfer_still_not_received_after_10_days/)

**The wrong-network send:**

> "Chose wrong network (BSC) in coin transfer to Coinbase. How to recover coins?"

[r/binance, 31 August 2021](https://www.reddit.com/r/binance/comments/pf2kr8/chose_wrong_network_bsc_in_coin_transfer_to/)

**Nigeria, on receiving at all:**

> "I learnt PayPal is not open to Freelancers based in Nigeria. Is there a way out?"

and the reply it drew:

> "Even if you use a VPN, the account is still at risk. I know about two persons who said theirs was disabled."

[Nairaland, 29–30 January 2025](https://www.nairaland.com/8329648/get-paid-paypal-freelancer-based)

**Nigeria, on what people expect to happen:**

> "When they block him account with $5000 inside he shouldn't come here screaming"

[Nairaland, 30 January 2026](https://www.nairaland.com/8608056/paypal-now-accepting-payments-nigeria)

The Reddit posts are quoted by title — their bodies sit behind Reddit's login wall — while both Nairaland threads were read in full. Availability and fees change: check your own account rather than a forum post.

## The solution

Pago turns an invoice into a URL.

1. **The freelancer creates a link** in one transaction (amount, note, expiry, payout split) and sends the URL.
2. **The client pays** with the stablecoins already in their wallet on X Layer, in one tap. A gasless option lets them pay with a free signature and no OKB.
3. **The contract pays out** exactly as fixed at creation: 0.5% fee, rest to the freelancer. No custody, no admin, no account for Pago to freeze.

**Business model:** a flat 0.5% fee per paid link, enforced on-chain and immutable, paid to a fixed fee account. No subscriptions, no custody float.

**Why not the alternatives:** bank wires and PayPal need accounts and take days. Hosted payment-link tools, card or crypto, typically put an account, a custodian or an admin key between you and the money. Pago is a contract with no admin and no account: it settles in seconds, and anyone can verify the payout rules on-chain.

**Who pays whom first:** the client pays first, and the money sits in the contract (not with Pago) until anyone presses *Release*. Then the contract pays the freelancer minus the 0.5% fee. The freelancer pays only the small gas cost of creating the link and, on the gasless path, of submitting the client's signature (about $0.002 in the mainnet proof). The client pays no gas on the gasless path.

## The story: who Pago is for

*Ada is an illustrative composite, not a named customer.*

**Meet Ada.** She is a freelance UI designer in Port Harcourt. A client in Germany owes her $400.

- **Bank wire:** $25–45 in fees, 3–5 days, and her bank details go to a stranger.
- **PayPal or Wise:** limited support from her country, and her account can be frozen.
- **"Just send crypto":** her client has to ask which chain, risk a wrong-network send, and buy gas first. He has never done this and does not want to learn.

Every option makes one side learn the other side's world.

**With Pago:**

1. Ada creates a link in one transaction and sends the URL on WhatsApp.
2. Her client opens it and sees the amount, the 0.5% fee and where the money goes, in plain words.
3. He pays with stablecoins he already holds on X Layer. If he has no OKB for gas, he signs once for free and Ada's side submits it.
4. The contract pays out exactly as fixed at creation. Nobody can reroute it, not Pago, not an admin, not a relayer.
5. Both sides get a receipt (PDF or CSV) built from on-chain events, and Ada takes her stablecoins home with the [off-ramp guide](#getting-your-money-home-off-ramp-guide).

### That exact flow, settled on mainnet

[`pago-261129-demo01`](https://pago-nu.vercel.app/xlayer.html?chainId=196#pay/pago-261129-demo01) is those five steps on X Layer mainnet, 2026-11-29. The amount is a test rather than a real invoice (0.1 USD₮0) and the payer is the author's own wallet, so it proves the flow and not demand:

| Ada's step | What happened on the live contract | Check it |
|---|---|---|
| 1. Creates a link in one transaction | `createLink` by the payee `0x7FCe520D…09b62`, block 77,147,734 | [tx `0xbfb33c65…11a3`](https://www.oklink.com/xlayer/tx/0xbfb33c652106f6d222c25c6e82579e84e263cc67b272cbc01354f643f91e11a3) |
| 2. Her client opens it and reads the terms | the pay card for this link, readable with no wallet at all | [open the invoice](https://pago-nu.vercel.app/xlayer.html?chainId=196#pay/pago-261129-demo01) |
| 3. He pays with a free signature, no OKB | `payWithAuthorization` relayed for a payer holding **0 OKB**; the payer's cost was exactly 0 | [tx `0xff17555c…97b3`](https://www.oklink.com/xlayer/tx/0xff17555c6d1f8bbb454e72351107864a0d87e009bf12d1e5f6371e19371597b3) |
| 4. The contract pays out exactly as fixed | `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)` — the taped-out Split3 rule ran inside the claim | [tx `0x275f6dd9…47ec`](https://www.oklink.com/xlayer/tx/0x275f6dd965a30d61ea9f58c30c9a132cbdcb9d0fc790ba6181cf60a88d8b47ec) |
| 5. Both sides get a receipt | rendered from that claim transaction's own events | [open the invoice](https://pago-nu.vercel.app/xlayer.html?chainId=196#pay/pago-261129-demo01) |

All three transactions are written up with their receipts in [RESEARCH §27](docs/RESEARCH.md).

**Three kinds of users:**

| Who | Their problem | How Pago solves it |
|---|---|---|
| **Freelancers** (payee) in emerging markets | Slow, costly, freezable cross-border payments | A link, settlement in seconds, 0.5% flat, no account to freeze |
| **Their foreign clients** (payer) | Fear of sending money to a stranger; crypto friction | Terms shown in plain words and locked by a hash the payer consents to; a gasless option removes the gas step |
| **Small teams and agencies** | Splitting one payment between collaborators | Two payout tables fixed at creation, for example a 60/40 split, with a safe default |

## Cost and market context

**How Pago compares.** The same $400 invoice from [Ada's story](#the-story-who-pago-is-for), seen from the payee's side. Competitor figures are each provider's own published pricing, read on 2026-11-30; the wire line is the $25–45 estimate from [the problem](#the-problem).

| Route | Cost to receive $400 | Time | What can still go wrong |
|---|---|---|---|
| **Pago** | **$2.00** (0.5% flat) plus about $0.002 of network gas | seconds | no account and no admin key to freeze — but the contract is not externally audited, so start small |
| **PayPal**, received internationally | **4.90% + a fixed fee** ≈ $19.60 before the fixed fee; then 3.0% to convert the currency and 2.0% + $1.50 to withdraw to a Nigerian wallet ([PayPal's Nigeria merchant fee page](https://www.paypal.com/ng/business/paypal-business-fees), updated 28 October 2026) | hours to days | account limitations and 180-day holds (posts above) |
| **Wise** | Wise's own US→Nigeria page prices $1,000 at **$5.77** from a Wise balance and **$12.18** by bank transfer, so **≈$2.31–$4.87** scaled to $400 ([wise.com](https://wise.com/us/send-money/send-money-to-nigeria)) | seconds once the balance is funded; funding it takes longer | both sides need bank rails and share bank details |
| **Bank wire** | **$25–45** plus any intermediary fees | 3–5 days | delays (post above), bank details handed over |
| **"Just send me crypto"** | gas only, about $0.002 on X Layer | seconds | the payer must pick a chain and hold gas, and a wrong-network send loses the money (post above) |

**What a payment costs, next to a wire.** Pago's fee is a flat 0.5%. The wire column uses the $25–45 estimate from [the problem](#the-problem) above; your bank's fee will vary.

| Invoice | Pago fee (0.5%) | Typical wire fee | Cheaper |
|---|---|---|---|
| $50 | $0.25 | $25–45 | Pago |
| $100 | $0.50 | $25–45 | Pago |
| $400 | $2.00 | $25–45 | Pago |
| $1,000 | $5.00 | $25–45 | Pago |
| $3,000 | $15.00 | $25–45 | Pago |
| $5,000 | $25.00 | $25–45 | even with a $25 wire |
| $9,000 | $45.00 | $25–45 | even with a $45 wire |

So Pago is built for invoices from roughly $50 to $3,000. Above about $5,000, a flat-fee wire can be cheaper on the sending side, and we do not claim otherwise. The table leaves out two things: network gas (about $0.002 per payment in the mainnet proofs above) and the cost of converting stablecoins to local currency, which depends on the platform you use (see the [off-ramp guide](#getting-your-money-home-off-ramp-guide)).

**Why the market is plausible.** An IMF note from June 2026, [Stablecoins in Nigeria: A Growing Cross-Border Channel](https://imf.org/en/news/articles/2026/06/16/stablecoins-in-nigeria), reports that:

- Nigeria accounts for roughly 60% of stablecoin inflows into sub-Saharan Africa since 2019;
- Nigeria ranked second globally on Chainalysis's 2024 Global Crypto Adoption Index (and sixth in 2025);
- the average cost of sending $200 to sub-Saharan Africa is still around 9% of the amount, against a global average of about 6% (World Bank figures cited by the IMF).

The IMF page does not give a stand-alone stablecoin total for Nigeria; its $59 billion figure covers crypto-asset inflows in general, so we do not use it as a stablecoin number. These figures show that Nigerians already use stablecoins for cross-border money. They do not show that anyone wants Pago specifically; see the next section.

## Business reality and demand

**Revenue, honestly.** A flat 0.5% fee means the fee target sets the volume, and the volume sets the number of invoices:

| Fees wanted per month | Payment volume needed | …in invoices of $100 | …of $300 | …of $1,000 |
|---|---|---|---|---|
| $100 | $20,000 | 200 | 67 | 20 |
| $500 | $100,000 | 1,000 | 334 | 100 |
| $1,000 | $200,000 | 2,000 | 667 | 200 |
| $5,000 | $1,000,000 | 10,000 | 3,334 | 1,000 |

**The third row is the one that matters:** $1,000 a month in fees needs $200,000 of monthly volume, about 667 invoices at $300. That is a small business, and we state it plainly — the fee is only worth building on if volume grows, which is why merchant embeds and more circuits are on the [roadmap](#future-work).

**Demand evidence, as of 2026-11-30.** This submission has no external users. Every link and every payment below was made by the author, to prove that the contract and the gasless path work. They show the product functions; they are not demand, and we do not count them as demand.

Full-range `eth_getLogs` scans of both events on all four deployments, from each contract's deploy block to the block head on 2026-11-30:

| Deployment | Range scanned | `LinkCreated` | `LinkPaid` |
|---|---|---|---|
| `0xd63Ae612…68E492c` (mainnet, superseded) | 76,435,642 → 77,224,047 | **0** | **0** |
| `0x2fC4180d…9F537D3e` (mainnet, superseded) | 76,820,955 → 77,224,047 | **2** | **2** |
| `0xE0cB4eef…A9eDC0` (mainnet, current) | 77,067,066 → 77,224,047 | **1** | **1** |
| `0x97266FBc…65E23c` (testnet, current until 2026-12-01) | 47,409,379 → 47,534,765 | **2** | **2** |

**Update, 2026-12-01.** Testnet was redeployed to the amount-threshold build (`0x51758C07…`, [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md)); `getLinksByCreator` on it returns exactly two links — `pago-261201-212835-a` and `pago-261201-212835-b` — both created by the same payee, both paid and claimed by the author. Still zero external users.

Five things fall out of that table, and each one is checkable:

- **Zero external users.** Every creator is `0x7fce520d…609b62` (the payee) except one predecessor link created from the author's second wallet `0x09502f2f…59c4` during the [documented browser click-through](#payer-paths-and-gasless-payments); every payer is one of `0x6256b90e…39ec7b`, `0xa5f9bf20…99fe7` (the relay submitter for that same click-through) or `0x3f1004AA…2FC4` (the testnet deployer). All five are the author's.
- **The oldest build was never used.** Its scan needed no topic filter at all: zero logs of any kind came back across 7,811 chunks, so the gasless-selector-buggy contract never took a link or a payment.
- **Nothing has moved since the current build went live**, except the one demo link below: the predecessor shows no `LinkCreated` after 77,067,066.
- **Every mainnet amount is exactly 100,000 base units** (0.1 USD₮0 at 6 decimals); both testnet links are 1,000,000 units of pUSD (**MOCK**).
- **One invoice, three transactions** — see [the mapping above](#that-exact-flow-settled-on-mainnet).

Anyone can reproduce this. X Layer's RPCs cap `eth_getLogs` at 100 blocks, so scan in 100-block chunks with `address` set to the contract and `topics[0]` set to `0x6ea8146c…4853d` (`LinkCreated`) or `0x73bca3a6…9361` (`LinkPaid`) — both are `cast keccak` of the event text in [`contracts-evm/src/Pago.sol`](contracts-evm/src/Pago.sol#L242). One chunk of the live contract:

```sh
cast logs --from-block 77147700 --to-block 77147760 \
  --address 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 \
  0x6ea8146c47a9f8f7843d1f1040e5aeb2b57d2e4d5d82dd7cf4106233e0d4853d \
  --rpc-url https://rpc.xlayer.tech
```

That returns the one `LinkCreated` in that window, at block 77,147,734.

## Getting your money home (off-ramp guide)

Pago pays you in USD₮0 or USDG on X Layer. To turn that into naira (or another local currency):

1. **Receive** the payout in your own wallet. Pago never holds your money after `claim`.
2. **Move it to a platform you trust** that accepts X Layer deposits for your token. Check the deposit network is *X Layer* before sending; a wrong-network send can lose funds. Send a small test amount first.
3. **Sell for local currency** with that platform's P2P or spot market, and withdraw to your bank account.
4. **Or keep it as dollars** in your wallet. Stablecoins are a hedge against local-currency swings.

> Pago does not provide a bank off-ramp itself (see [Limits](#limits)). Fees, limits and supported networks vary by platform and change over time, so confirm them there. Not financial advice.

## What it does

- **Create a link in one transaction.** Amount, note, expiry and two split tables (a default that must pay exactly 100%, plus a rule candidate) are fixed at creation. A share card with QR code follows.
- **Two payer paths.** Ordinary `approve` + `pay`, or a gasless EIP-3009 authorization the payer signs off-chain and anyone submits. Both settle on the mainnet contract.
- **Payout is computed, not argued.** At claim, the contract asks a published NAND-gate circuit for one bit: Split3 (104 gates — does the rule table total 100%) on mainnet, AmountAtLeast (16 gates — did the payment reach the threshold) on testnet. Both netlists are now taped out on X Layer mainnet as circuits 1 and 2. The bit only ever selects between the two tables fixed at creation; any failure (revert, garbage, gas exhaustion, unsafe verdict) falls back to the default table, so a link can never freeze.
- **Nobody can route the money.** `claim(linkId)` takes no result arguments, is callable by anyone, and pays only the selected table's recipients and the fee account, never the caller.
- **Receipts, CSV and PDF** rendered from real on-chain payout events, not UI state.
- **Testnet mirror** (chain 1952) with a labelled MOCK token and faucet. The mainnet page shows USD₮0 and USDG only.
- **Anyone can re-run the circuit, from the browser, with no wallet.** Every pay card carries *Prove the rules*, and `#prove/<linkId>` opens the same view directly: the page replays **every vector** of the link's circuit in its own TAP-02 simulator and compares each answer with the live processor over unsigned `eth_call`s — on mainnet's Split3 that ends at *"32,768 of 32,768 transitions match on X Layer mainnet."* (run live on 2026-11-29 against the demo link: 0 disagreements, 284s), and on testnet's AmountAtLeast it replays all 1,024 amount vectors against the circuit the testnet links are actually judged by.

## For judges: criteria map

| Criterion | Where to look |
|---|---|
| User value and commercial potential | [The problem](#the-problem), [cost and market context](#cost-and-market-context), [business reality and demand](#business-reality-and-demand), [off-ramp guide](#getting-your-money-home-off-ramp-guide) |
| Innovation | [A payout rule anyone can verify on-chain](#innovation-a-payout-rule-anyone-can-verify-on-chain) — two circuits (Split3, AmountAtLeast) and two live cases where a verdict changed who got paid; gasless payment with a front-run fix ([below](#security-fixes-found-after-launch)) |
| Ecosystem integration | Own TapeOut processor on mainnet hosting both circuits — Split3 as circuit 1, AmountAtLeast as circuit 2 (taped out 2026-12-02) — live two-leg `evaluatorPinned()` check, X Layer, USD₮0 and USDG ([Why a circuit](#why-a-circuit)) |
| Product readiness and UX | Live mainnet app, full create → share → pay → claim → receipt journey, gasless option, 150+ tests, browser e2e ([Tests](#tests)) |
| Demo video | [youtu.be/fVROnTbm_CA](https://youtu.be/fVROnTbm_CA) (2:41) — also at the top of this README |

---

## Innovation: a payout rule anyone can verify on-chain

**The usual way:** a payment app tells you it splits money correctly, and you trust that its contract code says what you think it says.

**Pago's way:** the payout rule is published as hardware, so you can check it instead of trusting it. The rule *"the three shares must add up to 100%"* is a **104-NAND-gate TapeOut circuit (Split3)** on X Layer mainnet.

- **Readable:** anyone can read the netlist and count the gates.
- **Runnable:** anyone can call `eval()` on X Layer and get the verdict computed by the chain.
- **Provable from your browser:** the page replays all 32,768 possible inputs against the live processor and reports how many match (see [Prove it yourself](#prove-it-yourself)).
- **Pinned:** the contract re-checks on every claim that the processor and circuit are still the recorded TapeOut code.

**A case where the verdict changed a real payout.** On 2026-11-19, on the testnet mirror, two sibling links were paid against the same contract. Both carried the same default table (payee takes 100%) and the same three seats (payee, deployer, deployer), but different rule tables. The first rule table was `10/6/4` — 20 steps, valid — so at `claim` the circuit passed it and the payout went by the rule table: the payee received 497,500 of the 995,000 remainder, the second seat received 497,500. The sibling's rule table was `10/8/5` — 23 steps, not 100% — the circuit rejected it, and the claim fell back to the default table, paying the whole 995,000 to the payee. Each claim's own event says which table paid (`usedRuleSplit` true and false), and every delta summed to zero. Record: [RESEARCH §17](docs/RESEARCH.md) — claims `0xf69d9a08…` and `0xd5c0d1f4…`.

**A second case, where the amount alone changed the payout.** On 2026-12-01, on testnet, two sibling links were created with *identical* tables — same default `20/0/0`, same rule `10/6/4`, same seats — and both were paid and claimed the same day. Only the amount differed: 500.00, exactly AmountAtLeast's threshold, and 400.00, one hundred steps under it. At `claim`, the circuit passed the first and the rule table paid (payee 248,750,000 of the 497,500,000 pool); it rejected the second and the default table paid (the whole 398,000,000 pool to the payee). Same contract, same tables, same day — the only thing that decided who got what was the circuit's verdict on the amount. Record: [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md) — claims `0x349263fc…` and `0x49bf2c9d…`.

**Honest about those cases.** Both were testnet exercises with MOCK tokens, and both verdicts came from the labelled EVM stand-in executing the real netlist bytes — not the taped-out hardware. The same two-leg exercise runs against a fork of mainnet with the recorded TapeOut references (fork suite in `contracts-evm/test/`). And **no mainnet payout has yet turned on a circuit verdict**: the 2026-11-29 mainnet demo link deliberately gave its rule table the same payee as its default table (every seat on the payee), so the settlement held whichever table the circuit chose. The claim event still records `usedRuleSplit=true` — the taped-out processor answered and the rule table paid.

**Plainly:** Split3 is a minimal, exhaustively verified proof of the pattern — the smallest rule that could be taped out, checked on all 32,768 of its possible inputs by two independent implementations, and the rule running on mainnet today. **AmountAtLeast** is the second, richer rule of the same shape — *did the payment reach the threshold?* — checked on all 1,024 of its inputs, running live on testnet as circuit 2 and taped out as circuit 2 on mainnet too (2026-12-02). Neither has yet changed a mainnet payout by its verdict — mainnet's Pago still judges Split3 as circuit 1, so a mainnet link is decided by circuit 1 today (the circuit identity is immutable there, so judging a mainnet link by circuit 2 means a new deployment — which is exactly what the 2026-12-01 testnet redeploy was).

**What the circuit is for, and what it is not.** The circuit makes the split rule *publicly verifiable on-chain*. It is **not** what keeps your money safe. Safety comes from the contract: the payout can only go to the recipients fixed at creation, the contract re-checks the 100% sum itself, and any circuit problem falls back to the default table. If the circuit disappeared tomorrow, payouts would still be correct. What you gain is a rule that a stranger can inspect and re-run without reading Solidity or trusting us.

**How it works at payout.** Each link carries two payout tables fixed at creation: a **Default** table (must pay exactly 100%) and a **Rule Candidate** table. At claim, the contract asks the circuit for a verdict. A pass selects the Rule table. Anything else (a fail, a revert, garbage, gas exhaustion, a failed pin check) selects the Default table. The circuit can only choose between the two stored tables. It can never invent a recipient or an amount, and a claim can never freeze.

**Limits of this design.** Split3 is deliberately the smallest rule that could be taped out; the pin check, every failure path and the tape-out record are under [Why a circuit](#why-a-circuit).

# Technical detail

## Contracts and networks

Full deployment history — superseded builds, how the three Pagos got here, and every earlier testnet run — is in [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md).

**Mainnet (X Layer, chain 196), live**

| Item | Value |
|---|---|
| **Pago (current)** | `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`, deployed 2026-11-28 |
| Deploy tx | `0x80b8b631ea0b2b9b62237348a54e9d88faa863cb02b770bbd3a8ec8726915db1` (block 77,067,066, 3,554,012 gas ≈ $0.006) |
| Runtime / codehash | 15,327 bytes / `0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5` (equals the pre-send prediction) |
| Verification | OKLink "Contract source code verified" (solc v0.8.28+commit.7893614a, optimizer 200 runs, MIT) |
| Gasless entry | `receiveWithAuthorization` `0x88b7ab63` (front-run fix) |
| `evaluatorPinned()` | `true` from block one |
| Tokens | USD₮0 `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` · USDG `0x4ae46a509F6b1D9056937BA4500cb143933D2dc8` (6 decimals, both EIP-3009) |
| Fee | 50 bps → `0x7FCe520D881454EA234d371E1256B75843609b62`, immutable |
| Processor + circuit | `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4` hosting **Split3 as circuit id 1**; served netlist byte-identical to `contracts-evm/script/split3-netlist.hex`; shell codehash `0x8c799a18…db545`. Created 2026-11-20; every Pago since is pinned to it |
| Beacon → implementation | `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` |

**Testnet (chain 1952)**, redeployed 2026-12-01 with the amount-threshold build — Pago here judges **circuit 2 (AmountAtLeast)** — and exercised end to end the same day ([`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md)):

- Pago `0x51758C07fCe03F75F767B0AD7d279de2334e8396`, pinned with `PAGO_PROCESSOR_CODEHASH=0xf488a12b…18119` (the stand-in's own keccak) and `PAGO_CIRCUIT_ID=2`
- pUSD **(MOCK)** `0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed`, processor stand-in **(EVM, not hardware)** `0x035E3638a05a70CB32FA831be985DdFfb6CD8505`, mock circuit beacon **(MOCK)** `0x6E2B1D5734Fc196345E6DD9004b872D3cf3B01BA`
- The testnet pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut references. The page never says a bare "pinned".
- Exercised 2026-12-01 with the same sound rule table `10/6/4` on both links: `pago-261201-212835-a` credited 500.00 — at the threshold, so the circuit passed and the **rule table paid** (payee 248.750000) — while `pago-261201-212835-b` credited 400.00, under it, so the circuit rejected it and the **default table paid** (payee 398.000000). Payee +646.750000, every delta sums to 0.

## How the beacon address is bound

`evaluatorPinned()`'s leg 2 asks a beacon for its `implementation()`. **That beacon address is a constructor argument** (`circuitBeacon`, readable on the contract). Pago cannot read another account's storage or parse bytecode on-chain, so the link between that argument and the real processor shell is established **offline, by disassembling the shell**. It is **not** "fully verified on-chain", and nothing here claims it is.

What *is* verified on-chain on every read: leg 1, the processor's `extcodehash` equals the recorded shell hash; leg 2, the configured beacon still reports the stored implementation address, whose code still hashes to the recorded implementation hash. `claim` re-runs both in the paying transaction.

Verify it yourself on X Layer mainnet (every value below was re-read live while rewriting this README):

1. `cast code 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 --rpc-url https://rpc.xlayer.tech` — the processor this Pago pins: a 295-byte beacon-proxy shell.
2. `cast keccak $(cast code 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 --rpc-url https://rpc.xlayer.tech)` → `0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545`, and `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "expectedProcessorCodehash()(bytes32)" --rpc-url https://rpc.xlayer.tech` must return that same value — that equality is leg 1. Inside the shell, exactly one `PUSH32` carries the beacon address `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C`, and `cast storage 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4 0xa3f0ad74e5423aebfd80d3ef4346578335a9a72aeaee59ff6cb3582b35133d50 --rpc-url https://rpc.xlayer.tech` (the EIP-1967 beacon slot) reads the same address.
3. `cast call 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C "implementation()(address)" --rpc-url https://rpc.xlayer.tech` → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`.
4. `cast keccak $(cast code 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2 --rpc-url https://rpc.xlayer.tech)` → `0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30`, and `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "expectedImplementationCodehash()(bytes32)" --rpc-url https://rpc.xlayer.tech` must return that same value — leg 2's stored reference.
5. `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "circuitBeacon()(address)" --rpc-url https://rpc.xlayer.tech` must return `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` — the address found inside the shell in step 2, so the configured beacon and the shell's hard-bound one agree. (The superseded `0x2fC4180d…7D3e` returns the same.)

**What the disassembly example was.** [`docs/RESEARCH.md` §18](docs/RESEARCH.md) disassembled official CPU #340 (`0x9de448A1CE9537d24199B3b5355239d73aA6F591`, shell hash `0x57aa306f…17d5`) because it was written before any Pago existed. The processor in step 1 is our own, built in the same shape: the two shell bytecodes are identical except the 32-byte IPFS metadata digest (re-checked live while rewriting this README), which is why ours carries its own shell hash `0x8c799a18…`. `ForkPin.t.sol` runs these references against a local fork of chain 196.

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

- **Current contract, 2026-11-29** ([RESEARCH §27](docs/RESEARCH.md)): create `0xbfb33c65…11a3`, gasless pay `0xff17555c…97b3`, claim `0x275f6dd9…47ec`. `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.0025, payer spent zero OKB.
- **Predecessor, 2026-11-25** ([§22](docs/RESEARCH.md)): create `0x9e38d977…f755a`, gasless pay `0x0cb7a79a…11f6`, claim `0x8eb3a165…0d45`. `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.002. The payee sent all three transactions for 0.000025276341263817 OKB; the payer's cost was exactly 0.
- **Browser click-through on mainnet:** create `0xf13b6e11…7081d`, relay submit `0xda916130…fd51d`, claim `0xa96fbfa3…313911`, each status 1 and indexed on OKLink.
- The encoder behind the *Sign payment authorization* button replays the settled mainnet payment byte for byte ([`frontend/test/gasless.test.mjs`](frontend/test/gasless.test.mjs)).

**What the payer does on the page**

1. Open the link in a wallet on the right chain holding at least the invoice amount. The signature is only offered while the balance covers it.
2. Press *Sign payment authorization*. No transaction, approval, gas or OKB.
3. Press *Submit signed payment* (that account pays gas) or *Copy authorization* to hand the JSON to any account with OKB.
4. The status moves `Open → Paid`. Anyone can press *Release* (or call `claim`) to pay out the split plus the 0.5% fee.

**If something fails, nothing is lost.** The signature is off-chain data. A refused or reverted submission moves no tokens and leaves the link as it was; the submitter loses at most that transaction's gas. The page keeps the draft until a successful payment, *Discard signature*, or a switch of account or link. If signing fails, fall back to `approve` + `pay`: same contract, same fee, same result.

## Security fixes found after launch

Two bugs in Pago's own code were found by tests and fixed before the current build went live. Neither affected a user's funds on mainnet.

- **Gasless selector bug (fixed 2026-11-25).** The first build asked the tokens for the wrong EIP-3009 function shape (`uint64` instead of `uint256`), so every gasless payment would have reverted. A mock token had hidden it; a mainnet-fork test caught it. No link was ever created on that build.
- **Signature front-run (fixed 2026-11-28).** Someone watching a payer's gasless signature could have submitted it to the token directly, trapping the payer's tokens in the contract. Settling through `receiveWithAuthorization` (only Pago, the recipient, can submit it) closes this, and a mainnet-fork suite proves the attack fails against the real USD₮0 and USDG.

Full write-up, with the failing test output, selectors and deployment steps: [`docs/BUG-HISTORY.md`](docs/BUG-HISTORY.md).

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
- **Live on testnet as circuit id 2** (deployed 2026-12-01, [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md)): every testnet link is judged by it, and on 2026-12-01 its verdict alone decided between two links carrying identical tables (500.00 passed → rule table paid; 400.00 → default table paid). **Taped out as circuit 2 on mainnet** on 2026-12-02 — both circuits now sit on the mainnet processor — but **mainnet's Pago still runs Split3 as circuit 1**, and the page never implies otherwise (the pay card says `Amount rule` or `Split3 rule` per network, never the other network's rule).

**Why this rule.** Split3 is deliberately the smallest rule that could be taped out — a minimal, exhaustively verified proof of the pattern (the two live cases where a verdict changed who got paid, with their caveats, are under [Innovation](#innovation-a-payout-rule-anyone-can-verify-on-chain)). A rule earns input bits only if it (1) decides money, (2) stays fully enumerable so the exhaustive proof holds, and (3) does not re-check what the contract already enforces elsewhere (the 100% sum, expiry, fixed fields — the amount threshold AmountAtLeast judges is enforced nowhere else in the contract, which is exactly why it qualifies as a circuit). Richer rules are on **mainnet hardware** now (AmountAtLeast taped out as circuit 2 on 2026-12-02), but a mainnet *Pago judging one* is future work: `circuitId`, beacon, implementation and both codehash references are immutable constructor inputs there, so judging by a different netlist means a new deployment — which is what the 2026-12-01 testnet redeploy did to bring AmountAtLeast live as circuit 2 on testnet.

**How Pago calls it.** Every link carries two split tables fixed at creation: a *default* (must pay exactly 100%, no setter) and a *rule* candidate. At `claim`, the contract derives the inputs from its own state and makes a strict, gas-limited `staticcall`. The single output bit only **selects** between the two stored tables; a rule can never invent a split, recipient or amount.

**`evaluatorPinned()`** is a live view, not a deploy-time constant. On every call it checks (1) the processor's `extcodehash` equals the recorded TapeOut shell hash, then (2) the beacon's `implementation()` equals the stored implementation address and that address's `extcodehash` equals the recorded implementation hash. `claim` runs it in the paying transaction (failing means the default table applies) and `createLink` runs it too (while it fails, new links are capped at `MAX_LINK_AMOUNT_UNPINNED[token]`).

- **A passing check proves,** at that moment: the shell code is the recorded byte sequence, and the beacon reports the recorded implementation address whose code is the recorded byte sequence.
- **It does not prove:** the proxy's delegation binding (verified offline by disassembly), that a future change cannot happen (only that any change is visible to the next read), or anything about what the payer's screen showed.
- **Probe result (RESEARCH §18):** the recorded implementation has no proxy layer, no upgrade selectors, zero EIP-1967 slots, no `DELEGATECALL`, no `SELFDESTRUCT`; the beacon's upgrade path is owner-gated with `owner() = 0` (frozen).

**Every failure lands in the same place.** A reverting processor, gas exhaustion, a short or long return, dirty padding, a payload byte outside `{0,1}`, a verdict the contract's own sum disagrees with, a failing pin check, a recipient whose transfer fails: each has its own handling and all bottom out at the default table fixed at creation, or the recipient's own withdrawable entry. The only ways `claim` reverts are "link not found" and "link is not paid". Fail-closed does not claim Split3 is correct; it holds even if Split3, its processor, or the chain around them are not.

**On testnet the processor is a labelled stand-in, not hardware.** TapeOut exists only on X Layer mainnet (no factory code on chain 1952, probe in [§17](docs/RESEARCH.md)), so `test/mocks/ProcessorStandIn.sol` runs the **real Split3 and AmountAtLeast netlist bytes** (circuit ids 1 and 2, `nextId()==3`) through the same TAP-02 evaluator that was proven bit-for-bit against a live mainnet processor.

**Split3 is taped out on mainnet.** The full Tier-2 chain ran as real transactions on chain 196: BEM fee → processor creation → mint → `tapeout(Split3)` → Pago deployed against the recorded references, with the codehash predicted before the send and asserted after. Receipts: `docs/tier2-mainnet-*.json`; run log: `docs/tier2-mainnet-run.log`; costs: [§14](docs/RESEARCH.md) (measured quote **$1.74** on 2026-11-20). Reproducible on a live fork: [§19](docs/RESEARCH.md).

**The processor is our own, on purpose.** Tapeing out onto a third-party processor is cheaper, but the processor owner controls minting, transistor cost and its rules. Our own processor keeps that control with the deployer; its shell differs from official CPU #340 only in the 32-byte IPFS metadata, so the recorded beacon and implementation references carry over and only the shell hash is per-deploy.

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

## Tests

```
cd contracts-evm
$env:XLAYER_RPC = "https://rpc.xlayer.tech"   # only the fork suites need it
forge test
```

- `PagoTest`: the full contract (guards, money paths, ledger, both payer paths)
- `PagoRuleTest`: the master-prompt rules (terms consent, circuit identity, the live implementation check, every processor fault falling back instead of freezing)
- `PagoInvariantTest` + `PagoFuzzTest`: conservation (payouts + fee == credited, balance ≥ owed, status never backward; 128,000 interleaved calls)
- `Split3Test`: the exhaustive circuit check; plus the TAP-02 reference evaluator's own suite
- `AmountAtLeastTest`: all 1,024 amount vectors against the plain `steps >= 500` statement (the second circuit, live on testnet as circuit 2 and taped out on mainnet)
- Fork suites prove the Tier-2 and Phase-0 claims against real X Layer mainnet state

**150+ tests, 0 failed** (latest source run 2026-12-01: whole `forge test` 174/174 including the fork suites; earlier record in [RESEARCH §26.1](docs/RESEARCH.md) and §17). The local suites need no network.

Frontend and browser tests:

```
node frontend/test/abi.test.mjs       # ABI codec: selectors + encoding vs cast, decoding vs live-chain vectors
node frontend/test/gasless.test.mjs   # gasless path: EIP-712 shape + byte-exact replay of settled mainnet tx
cd e2e; npm install
npx playwright test --project=smoke   # mocked chain, no egress
npx playwright test --project=testnet # read-only live checks, dispatched manually only
```

**What the tests do not prove:** no wallet signing is automated (approvals stay human, see `e2e/TESTNET.md` Journey D). The scripted journey has run (twelve transactions across deploy and both payer paths, deltas summing to zero, [§17](docs/RESEARCH.md)), the amount-threshold journey has run the same way (2026-12-01: eight transactions across both payer paths and both claims, deltas summing to zero, [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md)), and the browser journey has run on mainnet with real wallets (see gasless evidence above; record in [§16](docs/RESEARCH.md)).

## The frontend

`frontend/xlayer.html` (+ `xlayer.js`), live at [pago-nu.vercel.app](https://pago-nu.vercel.app/).

- **Buildless on purpose:** no bundler, no npm dependency, no vendored ethers. Calldata is encoded by `frontend/abi.js`, a hand-rolled ABI codec whose selectors came from `cast sig` and were cross-checked against deployed bytecode.
- **Reads need no wallet:** fee, allowlist, ledger, invoice state, balance, allowance and chain clock are unsigned `eth_call`s with endpoint failover.
- **The circuit can be re-proved from the page, by anyone:** `#prove/<linkId>` — also reached by the pay card's *Prove the rules* — replays every vector of the link's circuit in a TAP-02 simulator in the browser and compares each answer with the live processor, over unsigned `eth_call`s batched through Multicall3. Read-only end to end, no wallet, started only by its own button (opening the URL does the pre-read, not the run), and the verdict says only what that run saw — [Prove it yourself](#prove-it-yourself).
- **Writes go through an injected wallet** (MetaMask, OKX Wallet…): create → share card with QR → approve → pay → claim → cancel, plus a ledger with stats and filters. Contract rules are mirrored: 1–280-byte note, expiry in *chain* time, a `linkExists` check before anything is signed, the payee refused their own link with an explanation, and no approve/pay button while the balance is short.
- **MOCK tokens are labelled `MOCK` everywhere;** the mainnet build shows USD₮0 and USDG only.
- **The pay card reads like an invoice** in the same order in every state: payee and status, amount, note, then the invoice table (amount, 0.5% fee, link id, created, expires), then actions (*Sign payment authorization*, *Submit signed payment*, *Claim*). One-recipient links show a plain destination sentence and tuck the rule card into a collapsed **Payment details** disclosure; split links keep it open. Claimed links show the payout from the claim's own events.
- **Built for phones:** `width=device-width` viewport, a 480px card with fluid padding and amount size, tightened layout at ≤560px, 44px+ tap targets, wrapping addresses, native share sheet with clipboard fallback, `prefers-reduced-motion` support.

## How to use

> Written as `do X, see Y` so a reviewer can follow along without asking anyone.

**Cost:** testnet free; mainnet gas in OKB, except a gasless payer, who needs none.

1. **Open the app:** [pago-nu.vercel.app](https://pago-nu.vercel.app/) (mainnet: append `?chainId=196`). To run locally: `cd frontend && python -m http.server 8321`, then open `http://localhost:8321/pago-onboarding.html` (ES modules need http, not `file://`).
2. **Create a link.** Connect a wallet on the right chain, enter an amount and optional note, press *Create link*, approve. A share card follows: copy field, QR code, WhatsApp / Telegram / email buttons.
3. **Open the link** in a second browser profile. You see the amount, the 0.5% fee, the expiry and the destination in plain words. One recipient reads **"No split. The full amount, minus the 0.5% fee, goes to <address>."**; a split shows the rule table and **"If the rule check fails at payout time — or the circuit cannot be reached — this default table applies instead, so the link can never freeze."**
4. **Pay it.** Approve the token if needed and press *Pay*, or go gasless: *Sign payment authorization* (free), then *Submit signed payment* (or *Copy authorization* to any account with OKB). Watch `Open → Paid`.
5. **Watch it settle.** Anyone can call `claim`; it pays the selected table's recipients and the fee, never the caller. The payout renders from claim events.
6. **Check My links.** Press *Use my wallet* or load any creator address: id, amount, status, filters, CSV export, read from `getLinksByCreator`.
7. **See a rejection.** Pay less than the invoice, or pay an expired link: the transfer is refused or fully returned, the link stays `OPEN`, the payer loses only gas.
8. **Check the pin yourself.**
   - Mainnet: `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "evaluatorPinned()(bool)" --rpc-url https://rpc.xlayer.tech` → `true`
   - Testnet: `cast call 0x51758C07fCe03F75F767B0AD7d279de2334e8396 "evaluatorPinned()(bool)" --rpc-url https://testrpc.xlayer.tech` → `true` (against the MOCK stand-ins, which is why the page says "testnet pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut references")
9. **Prove the rules yourself — no wallet needed.** On any pay card press *Prove the rules*, or open `xlayer.html#prove/<linkId>` directly. The card shows the processor address (linked to its OKX/OKLink page), the circuit id and shape, the netlist hash and the live pin verdict, then **Prove all 32,768 vectors** replays the whole circuit in the browser against the live processor: *"32,768 of 32,768 transitions match on X Layer mainnet."* about five minutes later (284s measured on 2026-11-29). On a testnet link the same button reads **Prove all 1,024 vectors** — AmountAtLeast's entire input space — against the stand-in the testnet links are judged by. A run you stop says only how far it got and claims nothing else.

## Limits

- **No refunds.** Links are final once claimed.
- **Stablecoins only:** USD₮0 and USDG on X Layer.
- **No built-in cash-out.** Pago moves stablecoins between wallets; see the [off-ramp guide](#getting-your-money-home-off-ramp-guide).
- **No relay service.** A gasless payment is a free off-chain signature that the payee or any account submits, paying the gas.
- **Unaudited.** Self-reviewed and heavily tested, but not externally audited.

## Future work

- External audit of the contract and circuit interface
- More verified circuits (caps, multi-token splits)
- Merchant embeds so a seller can drop a payment link anywhere
- A guided off-ramp flow for freelancers

## Reused code and AI assistance

**Reused from my earlier [Polaris](https://github.com/RaphaelC4/Polaris) project** (GenLayer StudioNet, committed 23–26 Oct 2026; a different chain, not part of this submission): the static, build-step-free frontend structure (hash routing, tabbed shell, `?flat=1` screenshot flag) and its CSS conventions (`.tiny`, `.mono`, `.pill`, `.net-k`, `html.flat`).

**Written new for this submission:** the Pago contract and split-rule interface, the Split3 and AmountAtLeast circuits and netlists, the X Layer frontend (page, ABI codec, receipts) and the test battery (unit, fuzz, invariant, mainnet-fork, browser e2e). No GenLayer code, calldata codec or dependency appears in this build.

**Third-party code:** QR Code Generator by Kazuhiko Arase (MIT), vendored as `frontend/vendor/qrcode.js`; Satoshi by Indian Type Foundry, self-hosted `.woff2` under the [Fontshare licence](https://www.fontshare.com/licenses/itf-ffl) (see `frontend/fonts/README.md`).

**AI assistance:** written with AI assistance (Claude and OpenCode): contract, circuit, frontend and tests. Every on-chain claim in `docs/RESEARCH.md` was verified by running code against the chain, not by asking a model, and no address, transaction hash or test result here was invented.

## Hackathon diff

Everything from the X Layer work forward is in this repository. The tag `xlayer-pre` marks the state before it began, so `git diff xlayer-pre..HEAD` is the submission diff. The earlier NEAR build is marked by `pre-hackathon` (empty baseline) and `xlayer-pre` (its last state): `git diff pre-hackathon..xlayer-pre` shows it alone.

## Development and deploy

```
# contract suites (Foundry; only the fork suites need the RPC)
cd contracts-evm
$env:XLAYER_RPC = "https://rpc.xlayer.tech"
forge test                                 # 150+ tests: unit, fuzz, invariant, mainnet-fork

# frontend unit tests (plain node, from the repo root)
Get-ChildItem frontend\test\*.test.mjs | %{ node $_.FullName }

# browser e2e (from e2e/, npm install once; e2e/README.md has the detail)
npx playwright test --project=smoke
npx playwright test --project=testnet

# local preview
cd frontend && python -m http.server 8321  # http://localhost:8321/pago-onboarding.html
```

Keys belong in `.env`, never in the repository.

**Deploy:** the frontend is static (no build step, no server). The live site uses **Vercel**: from inside `frontend/`, run `npx vercel login`, `npx vercel link --project pago`, `npx vercel deploy --prod` (deploying from the repo root would ship the whole repo and serve no index page). Drag-and-drop at [vercel.com/new/drop](https://vercel.com/new/drop) or **Cloudflare Pages** (upload `frontend/`) also work. Hash routing keeps `#pay/<id>` links working on any static host.

## References

- [`docs/RESEARCH.md`](docs/RESEARCH.md): the build record (§16 page, §17 contract rule-by-rule, §18 pin investigation, §19 Tier-2 on a live mainnet fork, §21 current-build deploy receipt, §22 and §27 gasless settlements, §26 front-run-fix deploy)
- [`docs/DEPLOYMENTS.md`](docs/DEPLOYMENTS.md): every Pago deployment, superseded builds and earlier testnet runs
- [`docs/BUG-HISTORY.md`](docs/BUG-HISTORY.md): the two bugs found after launch, with failing tests and selectors
- [`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md): the split-rule interface (rules 1–10) the contract implements
- [`docs/FRONTEND-HANDOFF.md`](docs/FRONTEND-HANDOFF.md): selectors, struct layout, wording rules, verified read-backs
- [EIP-3009](https://eips.ethereum.org/EIPS/eip-3009) (`transferWithAuthorization`, `receiveWithAuthorization`) · [EIP-1967](https://eips.ethereum.org/EIPS/eip-1967)
- X Layer: RPC `https://rpc.xlayer.tech` · explorer [oklink.com/xlayer](https://www.oklink.com/xlayer) · docs [docs.xlayer.com](https://docs.xlayer.com/)
