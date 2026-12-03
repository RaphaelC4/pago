# Pago — the product case

*The long form behind the README: the problem, who Pago is for, what it
costs, the business math and how to use it. Sources and dates sit on the
lines themselves; how the circuits, the pin check and the gasless path
actually work is in [TECHNICAL.md](TECHNICAL.md).*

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

**Why not the alternatives:** bank wires and PayPal need accounts and take days. Hosted payment-link tools, card or crypto, typically put an account, a custodian or an admin key between you and the money. Pago is a contract with no admin and no account: it settles in seconds, and anyone can verify the payout rules on-chain. The crypto payment-link tools specifically are compared fee-by-fee in the [head-to-head section](#head-to-head-crypto-payment-links) below.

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

All three transactions are written up with their receipts in [RESEARCH §27](RESEARCH.md).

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

## Head-to-head: crypto payment links

The table above compares Pago with bank and PayPal rails. The closer competitors are the hosted crypto payment-link tools a freelancer finds when searching for one: BitPay, Coinbase Business, CoinGate, NOWPayments, CoinPayments, BTCPay Server and Stripe's stablecoin checkout. The fee column is what each provider takes from a **$400 invoice** — the same size as the wire table above — before network gas. All figures are each company's own published pricing, read on 2026-12-02 from the dated 2026 comparisons listed at the end.

| Provider | Fee on $400 | Who holds the money first | Account and geography | Payout rules anyone can verify? |
|---|---|---|---|---|
| **Pago** | **$2.00 (0.5%)** | **the contract — no one, until anyone presses Release** | **none: any X Layer wallet** | **yes — the rule table is in the verified source and readable on-chain** |
| BitPay | $8.25 (2% + $0.25) | BitPay, then daily settlement to your bank | merchant account with business verification; new merchants US/CA only (EEA, UK, AU paused) | no — a terms page, changeable |
| Coinbase Business | $4.00 (1%) | Coinbase (custodial) | US or Singapore legal entity; Coinbase Commerce closed 2026-03-31 | no — a terms page, changeable |
| CoinGate | ≈$6.50 (1% + €0.50 + 0.5% per crypto payout) | CoinGate balance, until you withdraw | 60 countries; **the US is not one of them** | no — a terms page, changeable |
| NOWPayments | $4.00 (1%; $6.00 with conversion) | **your wallet by default** (custody optional) | terms exclude US, EU, UK, UAE, Russia | no — a terms page, changeable |
| CoinPayments | $2.00–$12.00 (its own pages say 0.5%–3%) | pooled wallet | account; inactivity fees apply | no — a terms page, changeable |
| BTCPay Server | $0 + your hosting | **your wallet** | self-hosted; you run it; Bitcoin-first | open source, but the rules are your own server's configuration |
| Stripe stablecoins | $6.00 (1.5%; $3.20 via Link) | Stripe's fiat balance | US businesses; New York excluded | no — a terms page, changeable |

**Read the third column first.** Five of the seven alternatives hold your money in an account they control until they pay you out — the same freeze risk as PayPal, in a different currency. NOWPayments and BTCPay Server forward to a wallet you control, and Pago never holds it at all: the coins sit in the contract and the split is fixed before the client pays. The last column is the one Pago is built around — a client, a judge or the freelancer can read the exact payout rule on-chain in verified source, instead of trusting a pricing page that can change tomorrow.

**Where the others beat Pago, plainly.** The hosted ones include the way home: BitPay settles to your bank daily in seven currencies, CoinGate and Coinbase pay out to your account, Stripe ends in fiat — Pago pays stablecoins to a wallet every time, and turning those into cash is a separate step with its own fee (see the [off-ramp guide](#getting-your-money-home-off-ramp-guide)). They have support desks, terms of service, fraud screening and licensing — BitPay is a FinCEN-registered money services business, CoinGate holds a MiCA license — and they take many coins on many chains, where Pago is one chain with two supported tokens. They also have real customers and years of operating history: this submission has completed exactly two external transactions — two external users testing it, unprompted by the author in the second case (see [Demand evidence](#business-reality-and-demand)), the contracts are unaudited, and the 0.5% is a design decision, not a proven market price. None of them, including Pago, can offer a chargeback — that is a property of stablecoin payments, not a feature of any one product.

**Sources, read 2026-12-02** from comparisons dated 2026 that quote each provider's own pages: [Orbix, 2026-11-09](https://orbixpayments.com/guides/crypto-payment-gateway-fees), [Mintage Pay, checked 2026-11-10](https://mintagepay.com/crypto-payment-gateways-compared.html), [youraitools, 2026-11-10](https://youraitools.co/compare/crypto-payment-gateways), [Nuxo, 2026-11-14](https://nuxo.io/blog/crypto-payment-gateway-fees-compared), [AurPay, 2026-09-21](https://aurpay.net/aurspace/crypto-payment-gateway-fees-compared-2026/). Fees change, and where a provider's own pages disagree the table says so rather than picking one. Pago is not affiliated with any of these companies.

## Business reality and demand

**Revenue, honestly.** A flat 0.5% fee means the fee target sets the volume, and the volume sets the number of invoices:

| Fees wanted per month | Payment volume needed | …in invoices of $100 | …of $300 | …of $1,000 |
|---|---|---|---|---|
| $100 | $20,000 | 200 | 67 | 20 |
| $500 | $100,000 | 1,000 | 334 | 100 |
| $1,000 | $200,000 | 2,000 | 667 | 200 |
| $5,000 | $1,000,000 | 10,000 | 3,334 | 1,000 |

**The third row is the one that matters:** $1,000 a month in fees needs $200,000 of monthly volume, about 667 invoices at $300. That is a small business, and we state it plainly — the fee is only worth building on if volume grows, which is why merchant embeds and more circuits are on the [roadmap](#future-work).

**Demand evidence, as of 2026-12-03.** Two transactions involved people other than the author — both on 2026-12-03, both 0.1 USD₮0 tests inside a personal network. The first creator was onboarded by the author; her payer came through her referral; the second transaction was unprompted by the author (below). Every other link and every payment here was made by the author, to prove that the contract and the gasless path work; those show the product functions and are not counted as demand.

Full-range `eth_getLogs` scans of both events on all four deployments, from each contract's deploy block to the block head on 2026-11-30:

| Deployment | Range scanned | `LinkCreated` | `LinkPaid` |
|---|---|---|---|
| `0xd63Ae612…68E492c` (mainnet, superseded) | 76,435,642 → 77,224,047 | **0** | **0** |
| `0x2fC4180d…9F537D3e` (mainnet, superseded) | 76,820,955 → 77,224,047 | **2** | **2** |
| `0xE0cB4eef…A9eDC0` (mainnet, current) | 77,067,066 → 77,224,047 | **1** | **1** |
| `0x97266FBc…65E23c` (testnet, current until 2026-12-01) | 47,409,379 → 47,534,765 | **2** | **2** |

**Update, 2026-12-01.** Testnet was redeployed to the amount-threshold build (`0x51758C07…`, [`DEPLOYMENTS.md`](DEPLOYMENTS.md)); `getLinksByCreator` on it returns exactly two links — `pago-261201-212835-a` and `pago-261201-212835-b` — both created by the same payee, both paid and claimed by the author. Still no external users as of that date.

**Update, 2026-12-03 — the first external transaction.** Invoice [`pago-261203-131956-va`](https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-131956-va) ("Design Reconstruction Payment", 100,000 base units = 0.1 USD₮0) was created on the current mainnet deployment by `0xc048310B…4Fd1` — a freelancer — and paid by her client `0x6056C17C…e3b8`: paid 2026-12-03 12:24:42 UTC, claimed 12 seconds later, status `Claimed`, payout to the invoice's own recipient, fee to the fee account, single-recipient split `20/0/0` on both tables. No author wallet created or paid it — the only author-held wallet in the whole trail is the fee account receiving the disclosed 0.5% fee. Her words, quoted from a private chat: *"I got the receipt immediately after the payment. It was clear and it showed the amount and the transaction reference."* Anyone can re-read the whole thing: `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "getLink(string)(bool,(string,address,uint256,address,string,uint64,uint64,uint8,address,uint256,uint64,uint64,(address[3],uint8[3]),(address[3],uint8[3]),bytes32))" "pago-261203-131956-va" --rpc-url https://rpc.xlayer.tech`. The scans above end before it (head 77,224,047, 2026-11-30); the current mainnet contract now holds two links, not one. **The author onboarded exactly one person — the creator — and she brought the payer herself: two people testing, not a market.** What is not claimed: stranger discovery or scale. It does not change the verdict in this section.

**Update, 2026-12-03 — a second external transaction, inside the same circle.** Hours after the transaction above, its payer referred a friend: [`pago-261203-164234-nj`](https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-164234-nj) ("Payment for the Mr.Ben Design", 100,000 base units = 0.1 USD₮0), created by `0xfD71E4E9…15C0` (the referred friend) and paid by `0x7020AF34…94C` — a second wallet of the first payer, so both transactions sit inside one personal circle — paid 2026-12-03 15:48 UTC, claimed 12 seconds later, status `Claimed`, circuit 1. The author was not in the loop: no link, no message — and neither address appears anywhere in this repository. The referrer's words, quoted from a private chat (name initialled): *"[A.] refer me before… I wan refer you make you test Pago."* The referred payer's feedback, same chat: *"the transfer dey so fast, the receipt show wella"* — he noticed the 0.5% fee and paid it anyway, and asked for Bitcoin and Ethereum support, recorded here as feedback only (one chain, two stablecoins by design). **Two external users tested it, unprompted by the author in the second case — user value, not demand.** What is not claimed: stranger discovery or scale. It does not change the verdict in this section.

Five things fall out of that table, and each one is checkable:

- **Everyone in these scans is the author's.** Every creator is `0x7fce520d…609b62` (the payee) except one predecessor link created from the author's second wallet `0x09502f2f…59c4` during the [documented browser click-through](TECHNICAL.md#payer-paths-and-gasless-payments); every payer is one of `0x6256b90e…39ec7b`, `0xa5f9bf20…99fe7` (the relay submitter for that same click-through) or `0x3f1004AA…2FC4` (the testnet deployer). All five are the author's. (The scans end 2026-11-30; the first external transaction landed 2026-12-03 — see the update above.)
- **The oldest build was never used.** Its scan needed no topic filter at all: zero logs of any kind came back across 7,811 chunks, so the gasless-selector-buggy contract never took a link or a payment.
- **Nothing has moved since the current build went live**, except the demo link below and the first external transaction (2026-12-03 update above): the predecessor shows no `LinkCreated` after 77,067,066.
- **Every mainnet amount is exactly 100,000 base units** (0.1 USD₮0 at 6 decimals); both testnet links are 1,000,000 units of pUSD (**MOCK**).
- **One invoice, three transactions** — see [the mapping above](#that-exact-flow-settled-on-mainnet).

Anyone can reproduce this. X Layer's RPCs cap `eth_getLogs` at 100 blocks, so scan in 100-block chunks with `address` set to the contract and `topics[0]` set to `0x6ea8146c…4853d` (`LinkCreated`) or `0x73bca3a6…9361` (`LinkPaid`) — both are `cast keccak` of the event text in [`../contracts-evm/src/Pago.sol`](../contracts-evm/src/Pago.sol#L242). One chunk of the live contract:

```sh
cast logs --from-block 77147700 --to-block 77147760 \
  --address 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 \
  0x6ea8146c47a9f8f7843d1f1040e5aeb2b57d2e4d5d82dd7cf4106233e0d4853d \
  --rpc-url https://rpc.xlayer.tech
```

That returns the one `LinkCreated` in that window, at block 77,147,734.

## Getting your money home (off-ramp guide)

Pago pays you in USD₮0 or USDG on X Layer. **Pago does not provide an off-ramp** — there is no naira, no bank account and no conversion step anywhere in the product. Turning the stablecoins into cash is a separate action on a third-party platform, with its own account, KYC, fees and risks.

**One route, checked against the providers' own pages on 2026-12-02: deposit to OKX on X Layer, sell USDT for NGN on OKX P2P, receive a bank transfer.** OKX is the only service found that takes *both* Pago tokens as deposits on X Layer *and* runs a live naira market.

| Step | What the provider says (read 2026-12-02) |
|---|---|
| **Deposit USD₮0** | OKX supports USDT deposits on the **X Layer** network ([OKX help](https://www.okx.com/help/how-to-check-if-tokens-from-a-web3-wallet-are-supported-by-okx)), and USDT0 shows up there as ordinary USDT at the same contract Pago pays, `0x779Ded0c…736` ([OKX USDT0 FAQ](https://www.okx.com/help/usdt0-faq)). OKX charges no deposit fee; you pay only X Layer gas (about $0.002 in the mainnet proofs above). The minimum deposit is shown on the deposit page — below it the deposit is not credited. |
| **Deposit USDG** | OKX customers can deposit and withdraw USDG on X Layer ([Global Dollar Network, 2025-09-26](https://globaldollar.com/newsroom/global-dollar-network-announces-usdg-now-available-on-xlayer-from-okx)), contract `0x4ae46a50…2dc8`. Convert USDG to USDT inside OKX — OKX advertises zero-fee conversion between USDG, USD and USDT ([OKX Learn](https://www.okx.com/learn/what-is-usdg)) — because the naira P2P market trades USDT. |
| **Account** | Completed identity verification to deposit; a verified payment method **in your own name** to trade ([deposit help](https://www.okx.com/en-us/help/how-do-i-make-a-deposit-app), [P2P sell FAQ](https://www.okx.com/help/p2p-sell-crypto-faq)). |
| **Sell for naira** | P2P trading → Sell → NGN → pick an advert → the buyer pays you. OKX charges **0% P2P fee**, so the advert price is your cost ([OKX P2P FAQ](https://www.okx.com/help/p2p-sell-crypto-faq)). |
| **Bank transfer** | The payment must come from an account in the same name as your OKX account, and you confirm the money is in your own bank before releasing the crypto ([OKX P2P guidelines](https://www.okx.com/help/okx-p2p-general-trading-guidelines)). |

**What the naira market looked like** — counted from OKX's own advert lists by an independent reader: on **2026-11-23**, about 200 adverts buying USDT, a typical sell price of ≈**₦1,445 per USDT** for a ₦100,000 order, a smallest minimum order of **₦1,300**, bank transfer accepted by 94% of them, and a usual payment window of 15 minutes ([reading, 2026-11-23](https://brokeralmanac.com/rates/usdt-to-naira)); the same reading on 2026-10-11 was ≈₦1,362 with the same ₦1,300 minimum ([guide](https://brokeralmanac.com/guides/okx-p2p-nigeria)). Adverts, rates and limits move every day; the gap between the buy and sell price (0.3% in the October reading, 0.7% in November) plus any bank charge is your real cost. OKX may also hold some tokens for a period after purchase — check the status shown on your balance.

**We did not run a live small-amount cash-out.** That needs a KYC-verified OKX account and a bank account in the tester's name; this submission has neither, so every figure above is as published or as counted on the dates given, not as executed by us. Confirm all of it in your own account before sending funds.

**What was checked and is not the route:**

- **Nigerian apps** (Busha, Quidax, Luno, Roqqu) publish no X Layer network for USDT — Tron is the only network all four share ([Daya, read 2026-10-22](https://daya.co/blog/networks-nigerian-crypto-apps-support)) — so using one needs an extra bridge or swap hop off X Layer, with its own fee, delay and wrong-network risk. No such hop was verified here.
- **KTX** takes USDT and USDG deposits on X Layer ([2026-08-14](https://support.ktx.com/hc/en-001/articles/5576130623134-KTX-Now-Supports-USDT-and-USDG-Deposits-Withdrawals-on-X-Layer-2026-08-14)) but has no naira market.
- **OKX availability is per-account.** One third-party roundup (2026-10-23) lists Nigeria among OKX's restricted locations, while OKX's NGN pages and the counted adverts above were live through 2026-11-23. If NGN offers do not appear in your verified account, this route is not available to you.

**Or keep the dollars.** USD₮0 and USDG are stablecoins; holding them in your own wallet is a valid outcome, and Pago never touches them after `claim`.

> Pago does not provide, operate or endorse any off-ramp (see [Limits](#limits)). Fees, limits, supported networks and jurisdictional availability change without notice — confirm everything on the platform's own pages and in your own account before sending funds. Not financial advice.

## How to use

> Written as `do X, see Y` so a reviewer can follow along without asking anyone.

**Cost:** testnet free; mainnet gas in OKB, except a gasless payer, who needs none.

1. **Open the app:** [pago-nu.vercel.app](https://pago-nu.vercel.app/) — mainnet (196) is the default; append `?chainId=1952` for testnet. To run locally: `cd frontend && python -m http.server 8321`, then open `http://localhost:8321/pago-onboarding.html` (ES modules need http, not `file://`).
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
- **No off-ramp.** Pago moves stablecoins between wallets and never touches naira, a bank account or any exchange; cashing out is a third-party step (see the [off-ramp guide](#getting-your-money-home-off-ramp-guide)).
- **No relay service.** A gasless payment is a free off-chain signature that the payee or any account submits, paying the gas.
- **Unaudited.** Self-reviewed and heavily tested, but not externally audited.

## Future work

- External audit of the contract and circuit interface ([`AUDIT-PACKAGE.md`](AUDIT-PACKAGE.md) is the prepared scope — no audit has been performed)
- More verified circuits (caps, multi-token splits)
- Merchant embeds so a seller can drop a payment link anywhere
- More verified cash-out routes as platforms and regulations change (guides only — Pago itself would still not provide an off-ramp)
