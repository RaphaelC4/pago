# Pago

**Status:** Current Pago (gasless + front-run fix) is live and source-verified on X Layer mainnet — `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`, showing "Contract source code verified" on OKLink. A real 0.1 USD₮0 gasless payment settled **through it** on 2026-11-29 and another through its predecessor `0x2fC4180d…7D3e` on 2026-11-25, payer paid zero OKB both times, submission manual (no relay service). **Try it:** <https://pago-nu.vercel.app/> (mainnet: append `?chainId=196`). Reviewed and tested by the author: 150+ tests (unit, fuzz, invariant, mainnet-fork), addresses and hashes verified on-chain. Start with small amounts while you get comfortable.

**Send someone a link. Get paid in stablecoins.**

Pago turns an invoice into a URL. A freelancer sends a client a link; the
client pays with the stablecoins already in their wallet on X Layer; the
payout lands exactly where the split tables fixed at creation say it should —
0.5% fee, no custody, no account for anyone to freeze. The payer signs the
payment; from then on nobody has to sign anything.

Built for **X Layer TapeOut Accelerate** (Oct 16 – Dec 7 2026).

Run it from `frontend/` — static files, no build step, see
[Development](#development).

**What it does, in one list**

- **Create a link in one transaction.** Amount, note, expiry and two split
  tables — a default that must pay exactly 100%, and a rule candidate — are
  fixed at creation; a share card with a QR code follows.
- **Two payer paths, both offered by the pay card.** An ordinary ERC-20
  `approve` + `pay`, or a gasless EIP-3009 authorization the payer signs
  off-chain — the card's *Sign payment authorization* button — which is then
  submitted on chain to Pago by whoever holds the signature. **Both settle on the
  mainnet contract** — a live
  0.1 USD₮0 gasless payment settled through the current contract
  (`0xE0cB4eef…9eDC0`) on 2026-11-29 with the payer spending zero OKB
  (step 12, RESEARCH §27), which is also where the signature front-run fix
  lives; an earlier one settled through `0x2fC4180d…7D3e` on 2026-11-25
  (step 9, §22); see
  [The signature front-run and its fix](#the-signature-front-run-and-its-fix).
- **The payout is computed, not argued.** At claim, the contract asks a
  published 104-gate circuit (Split3) whether the rule table holds; anything
  wrong with the answer — revert, garbage, gas exhaustion, an unsafe verdict —
  leaves the default table in charge, so a link can never freeze.
- **Nobody can route the money.** `claim(linkId)` takes no result arguments,
  is callable by anyone, and can only pay the selected table's recipients and
  the fee account — never the caller.
- **Receipts, CSV and PDF** are rendered from real payout events read from
  the chain, not from UI state.
- **A testnet mirror** on chain 1952 with a MOCK token and a faucet; the
  mainnet page shows USD₮0 and USDG only.

---

## The problem

Getting paid across borders still costs money and time.

| Route | What it costs |
| --- | --- |
| Bank wire | $25–45 in fees, 3–5 days, bank details shared with a stranger |
| PayPal / Wise | Poor support from many countries, freeze risk, still not instant |
| "Just send me crypto" | Both sides must pick the same chain, avoid a wrong-network send, and understand gas |

Every route asks one side to learn the other side's world.

Pago removes that requirement. The payee creates a link in one transaction
and sends the URL; the payer signs once with what they already hold; the
contract settles per the tables fixed at creation. No invoice details over
chat, no seed-phrase hand-holding, nothing held in between.

---

## How it works

### The networks and the contracts

**Mainnet (X Layer, chain 196) — live.**

- **Pago (the current contract):** `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`
  — the one Pago this project points at. Deployed 2026-11-28 (RESEARCH §26):
  runtime 15,327 bytes, codehash
  `0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5`
  == the pre-send prediction, `evaluatorPinned()` true from block one, and it
  settles gasless through **`receiveWithAuthorization` `0x88b7ab63`** — the
  front-run fix, no third-party-submittable `transferWithAuthorization`
  path. The source is **verified on OKLink** —
  <https://www.oklink.com/x-layer/evm/address/0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0>
  shows "Contract source code verified" (solc v0.8.28+commit.7893614a,
  optimizer 200 runs, MIT license), so the explorer's Read Contract decodes
  every call. Deploy tx `0x80b8b631ea0b2b9b62237348a54e9d88faa863cb02b770bbd3a8ec8726915db1`,
  block 77,067,066, 3,554,012 gas ≈ $0.006.
- **Pago (superseded — selector-fixed build):** `0x2fC4180db7318F4364F6FC559A25359c9F537D3e`
  — deployed 2026-11-25 (step 8, RESEARCH §21), verified on OKLink, and the
  contract on which the **live 0.1 USD₮0 gasless payment settled that same
  day** (step 9, RESEARCH §22): payer `0x6256B90E…` spent zero OKB, and
  `LinkClaimed` paid 99,500 + 500 fee after the pinned Split3 processor
  returned a passing verdict. It predates the front-run fix (it settles
  through `transferWithAuthorization`), so it is superseded by `0xE0cB4eef…`
  above — its gasless evidence stays attached to it.
- **Pago (superseded — pre-fix build, do not use):** `0xd63Ae612Cf9Acb9Ac8F7801eF68E8e71068E492c`
  — deployed 2026-11-20, **carries the gasless selector bug**. No link has
  ever been created on it (see
  [The gasless selector bug and its fix](#the-gasless-selector-bug-and-its-fix)).
- **Tokens:** USD₮0 `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` · USDG
  `0x4ae46a509F6b1D9056937BA4500cb143933D2dc8` — 6 decimals, both EIP-3009
- **Fee:** 50 bps → `0x7FCe520D881454EA234d371E1256B75843609b62`, immutable
- **Processor + circuit (shared by all three Pagos):** `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4`
  hosting **Split3 as circuit id 1** — its served netlist is byte-identical
  to `contracts-evm/script/split3-netlist.hex`, shell codehash
  `0x8c799a18…db545`. Created 2026-11-20: each Pago since has been pinned to
  it — never a second processor.
- **Beacon → implementation:** `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C`
  → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`
- **`evaluatorPinned()`:** `true` — both legs of the live code check pass
- **Codehash:** the current Pago's deployed code matches the prediction made
  before the send:
  `0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5`
  (the 2026-11-25 build's was `0x684a360f…d598ed`; the superseded pre-fix
  build's was `0x175bafd0c7ac2d363bedbde2ac17ee8b12d4cd3e565028588f7aa95050f0305d`).

**How the three Pagos got here, in one paragraph.** On 2026-11-20 the full
Tier-2 chain ran live on X Layer mainnet — processor created, Split3 taped
out as circuit 1, and the first Pago (`0xd63Ae612…`) deployed against it —
but that build still carried the gasless selector bug, which the mainnet-fork
rehearsal caught days later once it routed Pago's own gasless path through
the real USD₮0/USDG instead of the pUSD mock that had hidden it (the mock
was deployed with the same wrong `uint64` shape). The fix (`d8fe725`, two
type keywords in `IEIP3009`) landed on 2026-11-24, and on 2026-11-25 the
fixed build was deployed as `0x2fC4180d…` **pinned to the very same processor
and circuit** (same recorded references, tx `0x37683583…98fe7`); a live
0.1 USD₮0 gasless payment settled through it later that day, and the old
contract was left link-less and superseded. Then the signature front-run was
found and fixed (`receiveWithAuthorization` instead of the third-party-
submittable `transferWithAuthorization`), and on 2026-11-28 the current build
was deployed as `0xE0cB4eef…` — again pinned to the same processor and
circuit, tx `0x80b8b631…5db1`, source verified on OKLink (RESEARCH §26).

Every address and hash above was read back from the chain, not typed from
memory: the read-back list is
[`docs/FRONTEND-HANDOFF.md` §9](docs/FRONTEND-HANDOFF.md), the 2026-11-20
Tier-2 receipts are `docs/tier2-mainnet-*.json` with the full run in
`docs/tier2-mainnet-run.log`, the current Pago's deploy receipt and
prediction are in [`docs/RESEARCH.md`](docs/RESEARCH.md) §21, and the build
record is [`docs/RESEARCH.md`](docs/RESEARCH.md) §17 and §19.

**Testnet (chain 1952) — redeployed 2026-11-28 from the receive-fix source
and exercised end to end (RESEARCH §26).** Pago
`0x97266FBc85CD4AC33dF1A55154eF1Cb55465E23c` — fresh deploy (the previous
testnet cache predated the front-run fix; it is kept as
`contracts-evm/.testnet-deploy.transfer-era.json.bak`), pinned with
`PAGO_PROCESSOR_CODEHASH=0x250c2eab…108b` — with pUSD **(MOCK)**
`0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed`, processor stand-in **(EVM, not
hardware)** `0xDEe9cA1a79878A70e0aBAE2180bd898D7384Ea09` and mock circuit
beacon **(MOCK)** `0xd712BBA75788813a32ccb7086D01c00C33281797`. **The testnet
pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut
references** — never a bare "pinned". Both legs of the live check pass here
against those stand-ins, so `evaluatorPinned()` reads `true`, feeBps is 50
and the configured cap is stored but not enforced while the check passes.

**Both payer paths ran end to end against this build (2026-11-28, RESEARCH
§26.3) and reconciled to the unit:** leg A settled through the receive path —
create `0xef3429fc…` → pay `0xbf9b7400…` → `0x4c3563e0…` → claim
`0x68f71395…` — and leg B through the ordinary path — create `0xf80786d6…`,
pay `0xc3d54d47…`, claim `0xe002be56…`. The payer deltas sum to **0**: every
unit the payer spent came back out as payout plus fee. `evaluatorPinned()`
true, feeBps 50, feeAccount `0x3f1004AA…2FC4`.

The earlier 2026-11-25 exercise against the previous testnet build
(`0xa65118a1…`, links `pago-261125-020108-a` / `-b`) reconciled the same way
— rule-6 claim paid from the **rule table** (payee 497,500 plus 497,500 back
to the rule seat, `usedRuleSplit=true`) and the other leg falling to the
default split (payee 995,000, `usedRuleSplit=false`); payee +1,492,500, payer
−1,492,500, contract kept 0 — and it remains the **selector post-fix proof**:
both the deployed Pago and the deployed mock carry the corrected `uint256`
EIP-3009 window, so the gasless leg settles through the same selector real
USD₮0 and USDG implement (`0xcf092995`); the mock's `digestOf` window helper
hashes to `0x91d26f16`, also `uint256` — test-only, since the real tokens have
no `digestOf`. The earlier 2026-11-19 run against the pre-fix pair
(`0x36d212b8…`) settled as well — but both sides shared the old `uint64`
shape and only agreed with each other, so it is kept as history, not as
evidence for real tokens. Another copy (`0xA4AA0B19…17bfF`) stays on
chain as the **failure-path proof**, where leg 1 is checked against the
recorded TapeOut shell the stand-in can never match, so both claims fell to
the default split instead ([`docs/RESEARCH.md` §17](docs/RESEARCH.md)). The
contract carries the master prompt's split-rule interface (rules 1–10,
[`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md)).

### How the beacon address is bound — stated plainly

`evaluatorPinned()`'s leg 2 asks a beacon for its `implementation()`. **That
beacon address is a constructor argument** (`circuitBeacon`, readable on the
contract): Pago cannot read another account's storage and cannot parse
bytecode onchain, so the link between that argument and the real processor
shell is established **offline, by disassembling the shell** — not derived
onchain. On mainnet the configured value is the beacon the recorded shell
hardcodes: **`0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C`**.

So a user has to trust the deployed constructor arguments for that binding —
this is **not "fully verified onchain"**, and nothing here claims it is.
What *is* verified onchain, on every read: leg 1 — the processor's
`extcodehash` equals the recorded shell hash; leg 2 — the configured beacon
currently reports the stored implementation address, and the code there still
hashes to the recorded implementation hash. `claim` re-runs both in the
transaction that pays.

Anyone can check the binding themselves on X Layer mainnet (chain 196):

1. `cast code 0x9de448A1CE9537d24199B3b5355239d73aA6F591 --rpc-url https://rpc.xlayer.tech`
   — processor #340: a 295-byte beacon-proxy shell.
2. `cast keccak $(cast code 0x9de448A1CE9537d24199B3b5355239d73aA6F591 --rpc-url https://rpc.xlayer.tech)`
   → `0x57aa306f…17d5`, the recorded shell hash.
   Look inside those bytes: the `PUSH32` literal and the EIP-1967 beacon
   slot both read `0xf70d1ed4…bd0991c`.
3. `cast call 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C "implementation()(address)" --rpc-url https://rpc.xlayer.tech`
   → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2`.
4. `cast keccak $(cast code 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2 --rpc-url https://rpc.xlayer.tech)`
   → `0x7a15c353…1b30`, the recorded implementation hash.
5. `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "circuitBeacon()(address)" --rpc-url https://rpc.xlayer.tech`
   must return `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` — the argument
   the constructor was given, i.e. the same address steps 1–2 found inside
   the shell. (The superseded `0x2fC4180d…7D3e` returns the same value.)

The disassembly and every recorded value are in
[`docs/RESEARCH.md` §18](docs/RESEARCH.md), and `ForkPin.t.sol` runs those
references against a local fork of chain 196.

### Payer paths

`pay(linkId, amount, expectedTermsHash)` is the ordinary path: approve, then
pay, both transactions signed by the payer. The second path is gasless — the
payer signs an EIP-3009 `receiveWithAuthorization` off-chain and any account
may submit it to Pago and pay the gas; its nonce is derived from
`(linkKey, payer)`, so one authorization can never pay two links. The token
accepts a receive only from its recipient — Pago itself — so nobody who
observes the signature can spend it directly; see
[The signature front-run and its fix](#the-signature-front-run-and-its-fix).
Both USD₮0 and USDG were proven
to support EIP-3009 on X Layer mainnet during Phase 0 — **but the first
build of Pago's own interface asked for it with the wrong argument types**,
so its gasless hop reverted against both tokens; the fix is live on the
current contract, where a real gasless payment settled on 2026-11-29; see
[The gasless selector bug and its fix](#the-gasless-selector-bug-and-its-fix).
Creation itself is an ordinary transaction the creator pays for — there is no
meta-transaction wrapper around `createLink`.

### Who relays a gasless payment

**Nobody — there is no relay service in this build.** Both payer paths
settle through ordinary transactions on X Layer:

- **Normal pay** is two transactions from the payer's own wallet: `approve`,
  then `pay`. The payer signs both and pays both gas fees; no third party is
  involved at any step.
- **Gasless pay** is one free off-chain signature: the payer signs an
  EIP-3009 `receiveWithAuthorization` (no gas, no token approval) and the
  **payee — or any account at all — submits it to Pago on chain and pays
  that gas.** The token itself only ever sees a call from Pago (its
  recipient), which is why an observer of the signature cannot spend it.
  `claim` only ever moves money to the link's payee and the fee account,
  never to the caller, so the submitter gains nothing by submitting: there
  is no funded hot wallet, no keeper and no service to trust or to run.

**Gasless status today — each claim with its receipt:**

- **Contract:** the live mainnet Pago `0xE0cB4eef…9eDC0` settles gasless
  through **`receiveWithAuthorization`** (the front-run fix); its predecessor
  `0x2fC4180d…7D3e` carries the fixed EIP-3009 selector but settles through
  the older third-party-submittable `transferWithAuthorization`. The `uint64`
  selector bug belongs only to the superseded `0xd63Ae612…492c`, which never
  had a link created on it.
- **The front-run fix is deployed:** source and frontend were redeployed
  together on 2026-11-28 — the live contract is `0xE0cB4eef…9eDC0`
  (RESEARCH §26), and the frontend's pinned address matches it. A
  receive-signed authorization sent to the *old* `0x2fC4180d…7D3e` would
  revert at the token, which is why the two were redeployed as a pair. The
  ordinary `pay()` path is unaffected either way. Details
  in [The signature front-run and its fix](#the-signature-front-run-and-its-fix).
- **Settled:** a real 0.1 USD₮0 gasless payment settled through the current
  `0xE0cB4eef…9eDC0` on **2026-11-29** with the payer spending zero OKB
  ([`docs/RESEARCH.md` §27](docs/RESEARCH.md)) — txs `0xbfb33c65…11a3`
  (create), `0xff17555c…97b3` (gasless pay), `0x275f6dd9…47ec` (claim),
  `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`. The earlier
  settlement on 2026-11-25 went through the predecessor `0x2fC4180d…7D3e`
  ([§22](docs/RESEARCH.md)) and stays attached to that build.
- **Clicked through:** the pay card's *Sign payment authorization* button ran
  end to end in a browser on mainnet — create `0xf13b6e11…7081d`, relay
  submit `0xda916130…fd51d`, claim `0xa96fbfa3…313911`, each status 1 and
  each indexed on OKLink.
- **Not provided:** no relay service, no keeper, no hosted wallet — every
  submission is a manual transaction by an account that holds OKB.

**Who pays gas, line by line:**

| Step | Sent by | Gas paid by |
| --- | --- | --- |
| Create the link | the payee's wallet | the payee |
| Sign the authorization | nobody — a signature, not a transaction | **nobody: no gas, no OKB** |
| Submit the authorization | the payee, the payer, or any account at all | whoever sends that transaction |
| `claim` / *Release* | anyone | the caller — who never keeps any of the money |
| Fallback `approve` + `pay` | the payer | the payer, two transactions |

In the 2026-11-25 proof the payee sent all three transactions —
0.000025276341263817 OKB (≈ $0.002) between them — and the payer's cost was
exactly 0. In the browser click-through the payer submitted it from their
own wallet, which held OKB.

**The web page offers it too — what the payer does, in order:**

1. **Open the link** in a wallet on the right chain, holding at least the
   invoice amount. The page offers the signature only while the balance
   covers it — a signature without balance would revert at submission.
2. **Press *Sign payment authorization*.** The wallet shows the EIP-712
   details (token, amount, nonce, Pago as recipient) and signs — **no
   transaction, no approval, no gas, no OKB needed**. The card then shows
   the draft as rows: signer, bound link id, nonce.
3. **Submit it.** The signing wallet presses *Submit signed payment* (that
   account pays the gas), or *Copy authorization* hands the JSON to any
   other account with OKB. The page keeps the draft with the account that
   signed it; the contract is what accepts a relay from anyone — it checks
   the signature against the signer, not the sender.
4. **The status moves `Open → Paid`.** Anyone can then press *Release* (or
   call `claim`): the split pays out plus the 0.5% fee, and the caller
   keeps nothing.

The encoder behind that button replays the settled mainnet payment byte for
byte ([`frontend/test/gasless.test.mjs`](frontend/test/gasless.test.mjs)),
and the four chain values it reads (token `name()`, link key, terms hash,
current nonce) were re-checked live against the contract. The original
scripted run across deploy and both payer paths remains in
[`docs/RESEARCH.md` §17](docs/RESEARCH.md).

**Who runs it: whoever's transaction it is.** Every state change — create,
pay, claim — is sent by the participant whose wallet it comes from.
Settlement is manual too: on a paid link the pay card shows a *Release*
button, and anyone may press it (or call `claim` themselves) — the caller
is never paid by it.

**If signing fails** — the wallet will not produce the authorization, the
RPC is having a bad day, anything — **fall back to a normal pay**: connect
the payer's wallet and send `approve` + `pay` from it. Same contract, same
0.5% fee, same result; the payer simply pays gas for those two transactions.

**If submission fails, nothing is lost.** The signature is off-chain data:
a refused or reverted submission moves no tokens, writes nothing, and
leaves the link exactly as it was. Concretely:

- **No transaction was sent** (wallet rejected it, the submitter has no
  OKB for gas, the RPC did not answer): nothing is spent at all. Try again,
  or *Copy authorization* and let an account with OKB submit it.
- **The transaction was mined and reverted**: the submitter loses only that
  transaction's gas — never the payment, because every rejection path rolls
  the whole call back. The contract refuses a link that is already `Paid`,
  cancelled or expired, an authorization bound to a different link, terms
  that no longer match, or — if the payer's balance changed since signing —
  a token balance that no longer covers the amount.
  **One caveat, now fixed:** *"a failed payment costs only gas"* was false
  in one scenario — if an observer of the payer's signature submitted it
  directly to the token before Pago did, the settle reverted but the payer's
  tokens were already trapped in Pago with the link uncredited and no rescue
  function. The switch to `receiveWithAuthorization` (only Pago, the
  recipient, can submit) closes that path; it is proven closed on a mainnet
  fork in [The signature front-run and its fix](#the-signature-front-run-and-its-fix).
- **The page keeps the draft.** It survives every failure: it is cleared
  only by a successful payment, *Discard signature*, or switching account
  or link — so the same card offers *Submit signed payment* again. Retry
  while the link is still `Open`; once it is not, the signature simply
  never fires, which costs nobody anything.

Either way the ordinary path stays open for the payer: `approve` + `pay`
from their own wallet while the link is `Open` — same contract, same fee,
same result. A signature can never pay a different link (its nonce is
derived from `(linkKey, payer)`) or the same link twice (the link leaves
`Open` on the first success).

### The gasless selector bug and its fix

**The gasless path once failed against the real tokens — this section is
that failure and its fix.** The bug lived in the build deployed 2026-11-20:
`payWithAuthorization` called a function the real tokens do not have, so the
token hop of every gasless payment reverted. The ordinary `pay()` path was
never affected. The current contract carries the fix (status at the end of
this section), and the record stays so nobody has to discover the failure
the hard way.

The `IEIP3009` interface inside `contracts-evm/src/Pago.sol` declared the two
authorization window arguments as `uint64`:

```solidity
function transferWithAuthorization(address from, address to, uint256 value,
                                   uint64 validAfter, uint64 validBefore,
                                   bytes32 nonce, bytes calldata signature) external;
```

Argument types are part of a function's selector, so that declaration hashes
to **`0xd8fde8d5`**. Real USD₮0 declares the same two arguments as `uint256`,
which hashes to **`0xcf092995`**. `payWithAuthorization` therefore called a
function the token does not have, and the token hop of every gasless payment
reverted. USDG is a diamond, and the mismatched call came back as
`FacetNotFound` — which is how it was caught.

**The fix is two type keywords in the interface.** `validAfter` and
`validBefore` are now `uint256`, matching the real tokens. Nothing else moved:

- `payWithAuthorization` keeps its selector `0x69c1372a`
- `createLink` keeps its selector `0x6c5b7a11`
- the deployed size stays 15,327 bytes
- `abi.js` and Pago's own ABI are unchanged, so the selector fix needed no
  frontend edit (the front-run fix below likewise left the ABI alone — it
  changed only the typed-data struct the wallet signs)

**Proven against a mainnet fork, not against a mock.**
`contracts-evm/test/PagoGaslessFork.t.sol` deploys a fresh Pago from the fixed
source onto a fork of chain 196, funds a payer with `deal()`, and signs a real
EIP-3009 authorization with `vm.sign` — no keystore and no mainnet transaction
involved. **10/10 passing**: a full settle against live USD₮0 and a
second full settle against live USDG (each: payer debited exactly, Pago
escrowed, `LinkClaimed(key, 995_000, 5_000, false)`, the payee paid 995,000,
the fee 5,000, escrow back to 0), a direct call proving USDG does not carry
the old selector, replay, expired, wrong-signer, wrong-nonce and
underpayment rejections — plus the two third-party-spend proofs added with
the front-run fix (next section).

**USDG too — and now proven the same way, not just probed.** USDG lacks the
old selector (`FacetNotFound` on `0xd8fde8d5`) but has the fixed one:
`0xcf092995` reaches the signature check and returns `InvalidSignature` for a
garbage signature, and a correctly signed authorization made with the payee's
key reached `InsufficientFunds` — the signature was accepted and the call
failed only for want of a balance. The fork suite then settles USDG
**end-to-end through Pago** against the genuine diamond
(`test_gaslessPaySettlesAgainstRealUSDG`: payer debited exactly, escrowed,
`LinkClaimed(key, 995_000, 5_000, false)`, payee 995,000, fee 5,000, escrow
0), and `test_usdgRejectsTheOldSelector` calls the diamond directly with the
uint64 form to prove that selector is really absent. USDG's `DOMAIN_SEPARATOR`
is `0x415f0706e345fcaf25d5be24c4fd7830d0054fc5742c51a0db9319c759bd3743`.
**Both allowlisted tokens are covered by the same cases.**

**Status: fixed, deployed and exercised on mainnet.** The corrected contract
was live on X Layer mainnet as `0x2fC4180d…7D3e` (step 8) and a real gasless
payment settled through it (step 9, RESEARCH §22); the front-run-fix build
superseded it on 2026-11-28 (step 11). So this README claims gasless works on
mainnet, evidenced by the transaction hashes below. The steps are:

1. ✅ interface fixed in `contracts-evm/src/Pago.sol`
2. ✅ mock token pinned to the real USD₮0 shape in all three places
3. ✅ fork test passing against live USD₮0
4. ✅ this record
5. ✅ full suite, smoke and testnet green
6. ✅ testnet redeploy and exercise of both payer paths
7. ✅ read-only mainnet preparation (fork rehearsal: deploy passed,
   ~$0.01, predicted codehash `0x684a360f…d598ed` recorded)
8. ✅ mainnet redeploy — fixed build live at
   `0x2fC4180db7318F4364F6FC559A25359c9F537D3e` (tx `0x37683583…98fe7`,
   block 76,820,955, codehash `0x684a360f…d598ed`, ≈ $0.006)
9. ✅ live 0.1 USD₮0 gasless demo — payer signed off-chain (zero OKB),
   payee relayed and claimed; txs `0x9e38d977…f755a` (create),
   `0x0cb7a79a…11f6` (gasless pay), `0x8eb3a165…0d45` (claim);
   `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.002
10. ✅ source verification — OKLink shows "Contract source code verified"
    for `0x2fC4180d…7D3e` (solc v0.8.28+commit.7893614a, optimizer 200,
    MIT); the submission inputs are kept in `contracts-evm/verify-oklink/`
    (`Pago.*`)
11. ✅ front-run fix deployed — the current contract
    `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` (tx `0x80b8b631…5db1`,
    block 77,067,066, codehash `0x200025ee…f9c5` == pre-send prediction,
    ≈ $0.006), **source verified on OKLink** with inputs
    `verify-oklink/Pago-receive.*`; frontend redeployed against it
    (RESEARCH §26)
12. ✅ live 0.1 USD₮0 gasless demo **on the front-run-fix contract** —
    payer signed off-chain (zero OKB), payee relayed and claimed; txs
    `0xbfb33c65…11a3` (create), `0xff17555c…97b3` (gasless pay),
    `0x275f6dd9…47ec` (claim), all 2026-11-29;
    `LinkClaimed(payout 99500, fee 500, usedRuleSplit=true)`, ≈ $0.0025
    (RESEARCH §27)

**The superseded mainnet contracts.** The Pago at
`0xd63Ae612Cf9Acb9Ac8F7801eF68E8e71068E492c` is the build that carries the
selector bug, superseded by `0x2fC4180db7318F4364F6FC559A25359c9F537D3e`,
which in turn was superseded by the current `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`
(it predates the signature front-run fix). **No payment link has
ever been created on `0xd63Ae612…`:** `getLinksByCreator` returns an empty
list for all
three addresses that have ever held its keys — the payee
`0x7FCe520D881454EA234d371E1256B75843609b62`, the payer
`0x6256B90E4f36ee9e7A16cd29E7705dbdc539ec7b` and the deployer
`0x3f1004AAeD662227d535D794dA679110111a2FC4` — and no `LinkCreated` event
has ever appeared in **any** block from its deployment at block 76,435,642
through block 76,842,620 (a full-range event scan, not a sample). Its
ordinary `pay()` path works; only the gasless hop is affected.

### The signature front-run and its fix

**A payer's signature could once be stolen — this section is that
vulnerability, its proof, and its fix.** The gasless authorization is
observable calldata the moment it is submitted, and before this fix Pago
settled through `transferWithAuthorization`, which both tokens allow **any
account** to submit. So an observer could take the payer's signature and
send it to the token directly, ahead of Pago:

1. the tokens move payer → Pago (the signature names Pago as the
   recipient, so the token honors it),
2. but `payWithAuthorization` never ran — the link is not credited,
3. and the authorization's nonce is now burned, so the honest submission
   reverts.

The payer is debited, the link never becomes `Paid`, and **there is no
rescue function** — the tokens sit in the contract with no way to claim
them. On an open link the payment can never settle. On a cancelled or
expired link — where a normal attempt costs only gas, because every guard
runs before any transfer — the front-run still drained the payer, because
the token knows nothing about link status. *"A failed payment costs only
gas" was false in exactly this one scenario.*

**Found the way the selector bug was: a failing test first.**
`contracts-evm/test/PagoFrontRun.t.sol` signs like the payer, lets an
attacker call the token directly, then lets the relayer settle — in all
three link states (open, cancelled, expired). Red, before the fix:

```text
attacker's direct call to transferWithAuthorization: true  ← signature stolen
relayer settlement through Pago:                     false ← nonce burned
payer balance before / after:                        1000000 0
tokens held by Pago:                                 1000000 ← trapped
claim: reverts "link is not paid"
```

**The fix: settle through `receiveWithAuthorization` instead.** Both
allowlisted tokens implement it, and both require `msg.sender == to` —
only the recipient, Pago itself, may submit it. The payer's signature
becomes unspendable anywhere else:

- submitted as a direct receive → refused, the caller is not the recipient;
- submitted as a transfer with the same bytes → refused, a different
  typehash means the recovered signer is not the payer.

Selectors, each from `cast sig`, never typed from memory:
`receiveWithAuthorization(address,address,uint256,uint256,uint256,bytes32,bytes)`
= **`0x88b7ab63`** · the transfer form = **`0xcf092995`** · the old
`uint64` form = **`0xd8fde8d5`** (absent on both tokens) · Pago's own
`payWithAuthorization` = **`0x69c1372a`** (unchanged by this fix).

The change touches `IEIP3009` and one call site in
`contracts-evm/src/Pago.sol`, the mock (kept exactly the live tokens'
shape, with a selector pin in the test so it can never drift the way the
`uint64` declaration did), and the frontend encoder —
`frontend/gasless.js` now signs `ReceiveWithAuthorization`.
`frontend/test/gasless.test.mjs` still replays the settled mainnet
calldata byte for byte: the calldata did not change, only the typed-data
struct the wallet signs.

**Proven on a mainnet fork, against both genuine tokens.**
`contracts-evm/test/PagoGaslessFork.t.sol` (fork of chain 196, **10/10**)
performs exactly the grief the test above describes — but against USD₮0
and USDG themselves:

| Attempt on the payer's observed signature | USD₮0 | USDG |
| --- | --- | --- |
| Attacker submits the receive directly | ❌ `TetherToken: to != msg.sender` | ❌ custom error `0x5454b17d` |
| Attacker submits the same bytes as a transfer | ❌ `TetherToken: invalid signature` | ❌ `InvalidSignature()` (`0x8baa579f`) |
| Honest settle through Pago afterwards | ✅ escrows the amount | ✅ escrows the amount |

Neither refused attempt burns the nonce, so the honest settlement still
works — and a full settle against each token (payer debited exactly,
`LinkClaimed(key, 995_000, 5_000, false)`, payee 995,000, fee 5,000,
escrow back to 0) passes in the same suite.

**Status: fixed, deployed and paired.** This repository's contract source and
frontend are the post-fix pair (contract settles through receive, frontend
signs receive), and both were **deployed together on 2026-11-28**: the live
mainnet contract is `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` (RESEARCH
§26), and the deployed site's pinned address matches it. The predecessor
`0x2fC4180d…7D3e` still settles through `transferWithAuthorization`, so a
receive-signed authorization sent *there* would revert at the token — that is
why the pair was redeployed rather than patched. The ordinary `pay()` path is
unaffected either way. The fix is proven against the genuine tokens by the
fork table above (and end to end on testnet, §26.3), so the redeploy carried
no new token-side uncertainty.

### Why a circuit

A payment split three ways is a rule: *the three shares must add up to 100%*.
Normally that rule lives in a few lines of contract code, and a reader has to
trust that the code says what they think it says and cannot be changed quietly.

**Split3** (`contracts-evm/src/circuits/Split3.sol`) states the same rule as a
piece of published hardware instead:

- The rule is a **TAP-02 netlist** — 15 input bits (three shares, each a 5-bit
  field counted in 5% steps: `20 = 100%`), one output bit, **104 NAND gates**,
  no latches and no references to anything else.
- It is **built, not hand-encoded**: `netlist()` assembles it from a half
  adder, a full adder and a compare, so the byte string can be read next to
  the arithmetic it encodes instead of being an opaque hex blob.
- The netlist is **verified exhaustively**. The whole input space is
  2^15 = 32,768 vectors, and `test/Split3.t.sol` evaluates every one of them
  through the TAP-02 reference evaluator and demands it agree with
  `Split3.holds(a, b, c)`, a plain `a + b + c == 20` written in Solidity. Two
  independent implementations of the rule agreeing on every possible input — a
  claim a reviewer can re-run with `forge test`, not a sample.
- Once taped out, anybody can call `eval()` **on X Layer itself** and get the
  rule's verdict computed by the chain, and anybody can read the netlist and
  count the gates themselves. There is no privileged reader, no oracle, and no
  admin who can relax the rule without deploying visibly different code.

**Why this rule, and not a fancier one.** *The three shares must add up to
100%* is deliberately the smallest rule that could be taped out — the
design, not a shortcut. A rule earns input bits only if it passes all
three tests:

- **It decides money.** The verdict selects between two payout tables
  fixed at creation, so the condition has to be a real payout condition,
  not a demonstration.
- **It stays fully enumerable.** Split3's input space is 15 bits — 32,768
  vectors — which is what lets `test/Split3.t.sol` prove the netlist agrees
  with plain arithmetic on *every* input instead of a sample. A time-based
  rule needs a timestamp input (40+ bits): the exhaustive proof, the
  strongest claim this project makes about its circuit, would decay into a
  sample the moment the rule got "more interesting".
- **It does not re-check what the contract already enforces, where it
  already enforces it.** The master prompt's own rule 2 names the full
  condition — "due date vs block.timestamp, credited amount, fields fixed
  at creation" — and each part is enforced fail-closed in contract code:
  the deadline reverts `pay` ("link has expired") against
  `block.timestamp`, the credited amount derives the payout base, and even
  a verdict of "yes" from the circuit is re-checked by the contract's own
  100% sum before a unit moves. `createLink` deliberately does *not* check
  the rule table's sum either — its sum is what Split3 judges. The circuit
  is handed the one open condition, the shape of the split, and nothing it
  would only have to agree with.

A fancier rule is not a drop-in change either: `circuitId`, the beacon, the
implementation and both codehash references are immutable constructor
inputs, so a new netlist means a new deployment — which is why richer
rules sit in [Future work](#future-work) rather than being squeezed in
before the audit.

**Pago now actually calls it.** Every link carries two split tables fixed at
creation: a *default* (must pay out exactly 100%, no setter) and a *rule*
candidate (shares 0–31, their sum is precisely what Split3 judges). At
`claim`, the contract derives the inputs from its own state and asks the
processor a strict, gas-limited `staticcall` — exact return length, strict
decoding — whose single output bit only ever **selects** between those two
stored tables; a rule can never invent a split, a recipient or an amount.
Whatever the processor does — reverts, returns malformed data, runs out of
gas, lies about an unsafe split, or vanishes — the default table pays, so a
link can never freeze. `evaluatorPinned()` turns true **only through rule 6's
two-leg onchain implementation check, and it is a live view rather than a
value frozen at deploy**: on every call it first compares `extcodehash` of
the deployed processor against the recorded TapeOut shell codehash (the shell
is a beacon proxy that hardcodes its beacon — probe and disassembly in
[`docs/RESEARCH.md` §18](docs/RESEARCH.md)), then calls the beacon's public
`implementation()` getter and requires the answer to equal the **stored
implementation address** *and* `extcodehash` of that address's code to equal
the recorded circuit implementation codehash — the master prompt's verbatim
instruction: "store the implementation address and its `extcodehash` and
verify both at claim." `claim` consults this check in the transaction that
pays (a failing check means the default table, not the rule table, applies)
and `createLink` consults it too (while it fails, every new link is capped at
`MAX_LINK_AMOUNT_UNPINNED[token]`) — so a change behind the beacon after
link creation is caught at payout time. Never the change detector, which
stays a public view anyone may run as evidence. **What a passing check
proves, at that moment:** the shell code is the recorded byte sequence and
the beacon still reports the recorded implementation address whose code is
the recorded byte sequence. **What it does not prove:** the proxy's
delegation binding (verified offchain by disassembly), that a future change
cannot happen — only that any change is visible to the next read, which is
exactly why the check runs live — or anything about what the payer's screen
showed. **The Q3 probe behind this (§18):** the recorded implementation
(`0x977f…29B2`) has no proxy layer of its own — no upgrade selectors, zero
EIP-1967 implementation/admin slots, no `DELEGATECALL`, no `SELFDESTRUCT` —
and the beacon's upgrade path is owner-gated with `owner() = 0` (frozen),
read-only probes today; nobody can swap it now, but a pin only ever proves
the code at the moment it was checked, hence the live re-run. Full
rule-by-rule audit: [`docs/RESEARCH.md` §17](docs/RESEARCH.md); the pin
investigation itself: [§18](docs/RESEARCH.md).

**Every failure lands in the same place — that is the architecture.** A
reverting processor, a call that exhausts the eval gas cap, a short or long
return, dirty padding, a payload byte outside `{0,1}`, a verdict the
contract's own sum disagrees with, a failing pin check, a recipient whose
transfer fails — each is an independent failure mode with its own handling
(strict decoding, the solvency re-check, the live two-leg check, `owed[]`),
and all of them bottom out at the default table fixed at creation, or at
the recipient's own withdrawable entry. The contract's header states the
invariant directly: the only ways `claim` reverts are "link not found" and
"link is not paid". Nothing about the circuit, the beacon, the pin or a
recipient can stop a paid link from paying out — fail-closed is not a
claim that Split3 is correct; it is the property that holds even when
Split3, its processor, or the chain around them are not.

**On testnet that processor is a labelled stand-in, not hardware.** TapeOut
exists only on X Layer mainnet (the factory has no code on chain 1952 —
probe recorded in §17), so `test/mocks/ProcessorStandIn.sol` implements the
same interface and runs the **real Split3 netlist bytes** through the same
TAP-02 evaluator that was proven bit-for-bit against a live mainnet
processor. The verdicts come from the netlist; the deploy log says
"EVM stand-in, not hardware". Its code is not the recorded TapeOut
implementation — on testnet leg 1 checks the stand-in's own codehash
instead, which is exactly why the page never says a bare "pinned" — so
`evaluatorPinned()` reads **true** there and the configured cap is stored
but not enforced while the check passes; mainnet runs the recorded
processor and the recorded beacon, both legs pass against the recorded
references, and the flag reads true for the recorded build.

The other reason is the hackathon: the X Layer TapeOut Accelerate track
explicitly asks for TapeOut circuits, contracts or onchain data
([evidence in `docs/RESEARCH.md` §11](docs/RESEARCH.md)).

**Split3 is taped out — live on X Layer mainnet.** The full Tier 2 chain ran
as real transactions on chain 196: BEM fee → processor creation → mint →
`tapeout(Split3)` → Pago deployed against the processor's recorded
references, with the runtime codehash predicted before the send and asserted
after it, and `evaluatorPinned()` reading `true` on the read-back. Receipts:
`docs/tier2-mainnet-*.json`, run log: `docs/tier2-mainnet-run.log`, cost
itemisation: [`docs/RESEARCH.md` §14](docs/RESEARCH.md) — the measured quote
was **$1.74** (2026-11-20), re-run immediately before purchase. The whole
chain is reproducible against a live fork of chain 196, fee to claim, with
the rule table paying one claim ([§19](docs/RESEARCH.md)).

**The processor is our own, on purpose.** The cheaper route — tape out onto
an existing third-party processor — was not taken because **the processor
owner controls it**: who may mint, what a transistor costs, and the
processor's own rules are theirs. Our own processor keeps that control with
the deployer; its shell differs from the official CPU #340 only in the
32-byte IPFS metadata, so the recorded beacon and implementation references
carry over and only the shell hash is per-deploy.

---

## Security

The tests assert every property below:

- **Funds move only per what the contract computed from its own onchain
  state**, or per one of the two split tables fixed at link creation — the
  default, or the rule table the circuit's verdict selected. No function
  accepts a recipient or an amount that the contract did not derive itself.
- **`claim(linkId)` takes no result arguments, is callable by anyone, and can
  only pay the selected table's recipients and the fee account — never the
  caller.** The money cannot be routed anywhere else by whoever triggers it.
- **A payer consents to the onchain terms.** `pay` and `payWithAuthorization`
  take `expectedTermsHash` and revert on a mismatch; `terms(linkId)` is the
  canonical byte string of everything immutable on the link, including both
  split tables, the fee and the circuit identity. This binds the payer to
  what is *recorded onchain* — it does not prove what their screen displayed,
  and nothing claims it does.
- **A failing recipient never blocks the others.** Every payout leg is an
  independent transfer; a failed leg becomes `owed[recipient][token]`,
  withdrawable only by that recipient, while the rest — fee included — pay in
  the same transaction.
- **The evaluator is never trusted blindly.** Any anomaly in its answer
  (revert, malformed return, gas exhaustion, a verdict that would overdraw the
  contract) falls back to the default table; while `evaluatorPinned()` reads
  false — re-checked live at every claim and link creation — every link is
  capped at `MAX_LINK_AMOUNT_UNPINNED[token]`.
- **The payee cannot settle their own link**, on either payer path.
- **An EIP-3009 signature is bound to exactly one link**: the nonce it must
  carry is derived from `(linkKey, payer)`, so an authorization signed for
  invoice A cannot be replayed against invoice B, and a link can only be paid
  once.
- **A rejected payment moves nothing.** Every guard runs before the token
  transfer, so an expired, cancelled, underpaid, wrong-terms or self-paid
  attempt costs the payer gas and no tokens. (The one scenario where a
  rejected settle did follow lost tokens — the signature front-run — is
  covered in
  [The signature front-run and its fix](#the-signature-front-run-and-its-fix)
  and closed by the switch to `receiveWithAuthorization`.)
- **The allowlist and expected decimals are fixed at construction.** Only
  allowlisted tokens can ever call back in; the deploy script aborts if the
  token's onchain `decimals()` disagrees with the value we wrote, and the
  contract never reads `decimals()` at runtime.
- **There is no always-on amount cap.** `MAX_LINK_AMOUNT_UNPINNED[token]`
  applies only while `evaluatorPinned()` reads false; on this deployment the
  check passes, so links are uncapped. Adding an always-on cap would be a
  contract change, and the source is frozen at this build.

**Status:** Current Pago (gasless + front-run fix) is live and source-verified on X Layer mainnet — `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`, showing "Contract source code verified" on OKLink. A real 0.1 USD₮0 gasless payment settled **through it** on 2026-11-29 and another through its predecessor `0x2fC4180d…7D3e` on 2026-11-25, payer paid zero OKB both times, submission manual (no relay service). **Try it:** <https://pago-nu.vercel.app/> (mainnet: append `?chainId=196`). Reviewed and tested by the author: 150+ tests (unit, fuzz, invariant, mainnet-fork), addresses and hashes verified on-chain. Start with small amounts while you get comfortable.

---

## Tests

```powershell
cd contracts-evm
$env:XLAYER_RPC = "https://rpc.xlayer.tech"   # only the fork suites need it
forge test
```

The local suites — `PagoTest` (the full contract: guards, money paths, ledger,
both payer paths), `PagoRuleTest` (the master-prompt rules: terms consent,
circuit identity, the live implementation check behind `evaluatorPinned()`, and every
processor fault proven to fall back instead of freezing), `PagoInvariantTest` +
`PagoFuzzTest` (conservation: payouts + fee == credited, balance ≥ owed,
status never backward — 128,000 interleaved calls in the invariant run),
`Split3Test` (the exhaustive circuit check) and the TAP-02 reference
evaluator's own suite — need no network at all. The fork suites prove the
Tier 2 and Phase 0 claims against real X Layer mainnet state. **150+ tests,
0 failed** (run 2026-11-24; build record:
[`docs/RESEARCH.md` §17](docs/RESEARCH.md)).

---

## The X Layer page

`frontend/xlayer.html` (+ `frontend/xlayer.js`) is Pago's own UI — deployed
live at <https://pago-nu.vercel.app/>.

- **Buildless on purpose**: no bundler, no npm dependency, no vendored ethers.
  Calldata is encoded by `frontend/abi.js`, a hand-rolled ABI codec whose
  selectors were produced with `cast sig` and cross-checked against the
  deployed bytecode; `getLink` and `getLinksByCreator` decode to named
  objects.
- **Reads need no wallet.** Fee, allowlist, ledger, invoice state, balance,
  allowance and the chain clock are unsigned `eth_call`s with endpoint
  failover, so the page — and the read-only Playwright project — render with
  nothing connected.
- **Writes go through an injected wallet** (MetaMask, OKX Wallet…): create →
  share card with QR → approve → pay → claim → cancel, plus a ledger with
  stats and state filters. The contract's rules are mirrored, not re-invented:
  a 1–280-byte note, expiry written in *chain* time, a `linkExists` id check
  before anything is signed, the payee refused their own link with an
  explanation instead of a reverting transaction, and **no approve/pay button
  while the balance is short** — only the MOCK faucet.
- **MOCK tokens are labelled `MOCK` everywhere** they are named; the mainnet
  build shows USD₮0 and USDG only.
- **The pay card reads like an invoice, in the same order, in every state.**
  Payee and status pill, the amount, the note ("for …"), then the *invoice*
  table — amount, fee (0.5%), link id, created and expires; *payee receives*
  while the link is unpaid; the *paid*/*claimed* timestamps once they exist —
  and only then the actions, named for the step (*Sign payment
  authorization*, *Submit signed payment*, *Claim*). One-recipient links lead
  with the plain destination sentence (quoted in the how-to below) and tuck
  the rule card into a **Payment details** disclosure: collapsed by default,
  one tap away, and never removed before the pay button — the rule in
  [`docs/FRONTEND-HANDOFF.md` §7](docs/FRONTEND-HANDOFF.md); split links keep
  the rule card open. A claimed link is the same invoice, only paid: the
  payout result replaces the pay button, every figure in it printed from the
  claim's own events — the pool is read back, never recomputed. The gasless
  draft is rows too: signer, bound link id, nonce.
- **The page is built for the phone it will be opened on.** `xlayer.html`
  ships a `width=device-width` viewport; the card caps at 480px and centres
  itself, its padding `clamp(1.05rem, 4.5vw, 1.5rem)` and the amount
  `clamp(38px, 10.2vw, 48px)` scaling with the viewport. At ≤560px it
  tightens — gutters to `.75rem`, card padding to `1rem .9rem`, radius to
  23px, invoice rows to 41px, buttons to 52px (54px above), the amount to
  `clamp(35px, 10.5vw, 45px)`. The **Payment details** summary keeps a 44px
  tap target, addresses and ids wrap inside their row
  (`overflow-wrap: anywhere`) instead of overflowing it, and the share button
  uses the platform's native sheet (`navigator.share`) with
  copy-to-clipboard fallback; motion honours `prefers-reduced-motion`, and
  `styles.css` steps through 23 media queries, at 899, 760, 560, 390 and
  359px among them.

```powershell
node frontend/test/abi.test.mjs       # ABI codec: selectors + encoding vs cast, decoding vs live-chain vectors
node frontend/test/gasless.test.mjs   # gasless path: EIP-712 shape + byte-exact replay of settled mainnet tx
cd e2e; npm install
npx playwright test --project=smoke   # 34 tests: mocked chain, no egress
npx playwright test --project=testnet # read-only live checks, dispatched manually only
```

**What it does not prove:** no signing is automated — wallet approvals stay
human, in `e2e/TESTNET.md` Journey D (the *scripted* journey has also run:
twelve transactions across deploy and both payer paths, deltas summing to
zero, with the rule table paying one claim and the fallback paying the
other — [`docs/RESEARCH.md` §17](docs/RESEARCH.md)). The browser journey
has been run end to end in a browser with real wallets, on mainnet: a
wallet created the link, the pay card's *Sign payment authorization*
signed off chain, *Submit signed payment* relayed it on chain, the payment
settled, and *Release* paid the split — `0xf13b6e11…7081d` (create),
`0xda916130…fd51d` (submit) and `0xa96fbfa3…313911` (claim), each status 1
and each indexed on OKLink — with `gasless.test.mjs` replaying the settled
mainnet payment byte for byte behind it. On the ordinary path the payer still
signs and pays both transactions themselves, while any account can submit an
EIP-3009 authorization off chain.
Full record: [`docs/RESEARCH.md` §16](docs/RESEARCH.md)
(page) and [§17](docs/RESEARCH.md) (contract). **That run exercised the tokens'
EIP-3009 directly; the selector bug below was found afterwards, in Pago's own
interface, and was fixed before the current contract was deployed** — the
live contract carries the fix and settled a real gasless payment on
2026-11-29 (RESEARCH §27), while its predecessor settled one on
2026-11-25; see
[The gasless selector bug and its fix](#the-gasless-selector-bug-and-its-fix).

---

## How to use

> Written as `do X, see Y` so a reviewer can follow along without asking anyone.

**Network:** X Layer — testnet (1952) with the MOCK faucet, or mainnet (196)
via `?chainId=196`. **Cost:** testnet free, mainnet gas in OKB — except a
gasless payer, who needs none: whoever submits the signature pays.

1. **Serve the frontend** — or skip this: the hosted page is
   <https://pago-nu.vercel.app/> (mainnet: append `?chainId=196`). To run
   locally, `cd frontend && python -m http.server 8321` and
   open `http://localhost:8321/pago-onboarding.html` (ES modules need http,
   not `file://`).
2. **Create a link.** Connect a wallet on the right chain, enter an amount
   (prefilled at 10 — change it) and an optional note, press *Create link*,
   approve the transaction. The share card follows: copy field, QR code,
   WhatsApp / Telegram / email buttons.
3. **Open the link** in a second browser profile. See the amount, the 0.5%
   fee, the expiry, and the destination in plain words — one recipient reads
   **"No split. The full amount, minus the 0.5% fee, goes to \<address\>."**,
   a split reads the full rule table with the sentence **"If the rule check
   fails at payout time — or the circuit cannot be reached — this default
   table applies instead, so the link can never freeze."**
4. **Pay it.** Approve the token if the allowance is missing, press *Pay*,
   approve the transaction — or take the gasless path instead: *Sign
   payment authorization* (free, needs no OKB), then *Submit signed
   payment*, or *Copy authorization* to any account that holds OKB. Watch
   the status move `Open → Paid`.
5. **Watch it settle.** Anyone can call `claim`; it pays the selected table's
   recipients and the 0.5% fee, never the caller. The payout result renders
   from the claim events: seat legs, fee and claim transaction, with the rest
   behind *More details*.
6. **Check My links.** Press *Use my wallet* — or load any creator address:
   id, amount, status, filters, CSV export — read straight from
   `getLinksByCreator`, unsigned.
7. **See a payment rejected.** Send less than the invoice (or pay an expired
   one): the transfer is refused or fully returned, the link stays `OPEN`,
   and the payer loses only gas.
8. **Check the pin yourself.** Copy-paste, mainnet:
   `cast call 0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0 "evaluatorPinned()(bool)" --rpc-url https://rpc.xlayer.tech`
   → `true`, against the recorded TapeOut references (read back after the
   2026-11-28 deploy, RESEARCH §26.2). Testnet:
   `cast call 0x97266FBc85CD4AC33dF1A55154eF1Cb55465E23c "evaluatorPinned()(bool)" --rpc-url https://testrpc.xlayer.tech`
   → `true` as well — there both legs pass against the stand-ins, which is
   why the page labels it "testnet pin reference is
   the MOCK stand-in; mainnet uses the recorded TapeOut references" instead
   of a bare "pinned".

---

## Limits

- **No refunds.** Payment links are final once claimed.
- **Pays in stablecoins.** USD₮0 and USDG on X Layer.
- **No cash-out.** Pago moves stablecoins between wallets; there is no bank off-ramp.
- **No relay service.** A normal payment is sent from the payer's own wallet; a gasless one is a free off-chain EIP-3009 signature that the payee — or any account — submits, paying the gas. **The gasless leg settles on mainnet** (proven live 2026-11-29 on `0xE0cB4eef…`, RESEARCH §27, and on 2026-11-25 on `0x2fC4180d…`, §22); there is no hosted relayer — whoever holds OKB submits it.

---

## Future work

- **External audit** of the contract and the circuit interface.
- **More verified circuits** — caps and multi-token splits.
- **Merchant embeds** so a seller can drop a payment link anywhere.

---

## Reused code and AI assistance

**Reused from my earlier [Polaris](https://github.com/RaphaelC4/Polaris) project**
(GenLayer StudioNet, committed 23-26 Oct 2026 — a different chain, not part of
this submission):

- The static, build-step-free frontend structure: hash routing, the tabbed
  shell, and the `?flat=1` screenshot flag.
- The CSS conventions that came with it: `.tiny`, `.mono`, `.pill`, `.net-k`
  and `html.flat`.

**Written new for this submission:** the Pago contract and its split-rule
interface, the Split3 circuit and its netlist, the X Layer frontend (page,
ABI codec, receipts) and the test battery — unit, fuzz, invariant,
mainnet-fork and browser e2e.

**Not used:** no GenLayer code, calldata codec or dependency appears anywhere in
this build.

**Third-party code:**

- QR Code Generator by Kazuhiko Arase (MIT, per the file header) — vendored as
  `frontend/vendor/qrcode.js`; renders the QR in the browser with no image
  request.
- Satoshi by Indian Type Foundry — self-hosted `.woff2`, free under the
  [Fontshare licence](https://www.fontshare.com/licenses/itf-ffl); documented
  in `frontend/fonts/README.md`.

**AI assistance:** this build was written with AI assistance (Claude and
OpenCode) — the contract, the circuit, the frontend and the tests. Every
onchain claim in `docs/RESEARCH.md` was verified by running code against the
chain rather than by asking a model, and no address, transaction hash or test
result in this repository was invented.

---

## Hackathon diff

Everything from the X Layer work forward is committed in this repository; the
tag `xlayer-pre` marks the state before it began, so
`git diff xlayer-pre..HEAD` is the submission diff in one command.

What is new versus the earlier NEAR build is pointed at by tags rather than
carried in the tree: `pre-hackathon` marks the empty baseline that build grew
from and `xlayer-pre` its last state, so `git diff pre-hackathon..xlayer-pre`
shows that build on its own.

---

## Development

```powershell
# contract suites — Foundry; only the fork suites need the RPC
cd contracts-evm
$env:XLAYER_RPC = "https://rpc.xlayer.tech"
forge test                                 # 150+ tests: unit, fuzz, invariant, mainnet-fork

# frontend unit tests — no dependencies, plain node (repo root)
Get-ChildItem frontend\test\*.test.mjs | %{ node $_.FullName }

# browser e2e (from e2e/, npm install once; e2e/README.md has the detail)
npx playwright test --project=smoke        # 32 mocked tests, no egress
npx playwright test --project=testnet      # live read-only checks, manual dispatch only

# local preview (ES modules need http, not file://)
cd frontend && python -m http.server 8321  # → http://localhost:8321/pago-onboarding.html
```

Keys belong in `.env`. Never in the repository.

---

## Deploy

The frontend is static: no build step, no server, no GitHub. Any host that
serves a folder works.

- **Vercel — what the live site uses.** <https://pago-nu.vercel.app/> is the
  `pago` project. To update it: `npx vercel login`, then run
  `npx vercel link --project pago` and `npx vercel deploy --prod` **from
  inside `frontend/`** — the CLI uploads whatever directory it runs in, so a
  deploy started at the repository root would ship the whole repo and serve
  no index page. Drag-and-drop works too: open
  <https://vercel.com/new/drop>, drop the `frontend/` folder, and it returns
  an HTTPS URL in a few seconds.
- **Cloudflare Pages** — Workers & Pages → Create → Pages → *Upload assets*,
  then upload `frontend/`.

Hash routing stays intact (`#pay/<id>`), so payment links work as soon as the
folder is uploaded.

---

## References

- [`docs/RESEARCH.md`](docs/RESEARCH.md) — the build record: §16 (page),
  §17 (contract, rule-by-rule), §18 (pin investigation), §19 (Tier 2 on a
  live mainnet fork)
- [`docs/MASTER_PROMPT.md`](docs/MASTER_PROMPT.md) — the split-rule interface
  (rules 1–10) the contract implements
- [`docs/FRONTEND-HANDOFF.md`](docs/FRONTEND-HANDOFF.md) — selectors, struct
  layout, wording rules, verified read-backs
- [EIP-3009 `transferWithAuthorization` · `receiveWithAuthorization`](https://eips.ethereum.org/EIPS/eip-3009)
  · [EIP-1967 proxy slots](https://eips.ethereum.org/EIPS/eip-1967)
- X Layer: RPC `https://rpc.xlayer.tech` · explorer
  <https://www.oklink.com/xlayer> · docs <https://docs.xlayer.com/>
