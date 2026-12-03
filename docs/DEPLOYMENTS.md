# Deployment history

Every Pago deployment, newest first, with the reads and receipts that back each
entry. The README's [Contracts and networks](../README.md#contracts-and-networks)
section keeps only the live addresses; this file is the record of how they got
there.

**Mainnet:** X Layer chain 196 · **Testnet:** chain 1952.

---

## Mainnet (chain 196)

### Pago — current build, receive-fix (deployed 2026-11-28)

| Item | Value |
|---|---|
| **Pago (current)** | `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`, deployed 2026-11-28 |
| Deploy tx | `0x80b8b631ea0b2b9b62237348a54e9d88faa863cb02b770bbd3a8ec8726915db1` (block 77,067,066, 2026-11-28 03:21:42 UTC, 3,554,012 gas ≈ $0.006) |
| Runtime / codehash | 15,327 bytes / `0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5` (equals the pre-send prediction) |
| Deployer | `0x3f1004AAeD662227d535D794dA679110111a2FC4`, nonce 26 → 27 |
| Verification | OKLink "Contract source code verified" (solc v0.8.28+commit.7893614a, optimizer 200 runs, MIT) |
| Gasless entry | `receiveWithAuthorization` `0x88b7ab63` (front-run fix) |
| `evaluatorPinned()` | `true` from block one |
| Tokens | USD₮0 `0x779Ded0c9e1022225f8E0630b35a9b54bE713736` · USDG `0x4ae46a509F6b1D9056937BA4500cb143933D2dc8` (6 decimals, both EIP-3009) |
| Fee | 50 bps → `0x7FCe520D881454EA234d371E1256B75843609b62`, immutable |
| Processor + circuit | `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4` hosting **Split3 as circuit id 1**; served netlist byte-identical to `contracts-evm/script/split3-netlist.hex`; shell codehash `0x8c799a18…db545`. Created 2026-11-20; every Pago since is pinned to it |
| Beacon → implementation | `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` → `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` |

Full write-up: [`docs/RESEARCH.md` §26](RESEARCH.md) (deploy + OKLink
verification), [`docs/RESEARCH.md` §27](RESEARCH.md) (the 2026-11-29 gasless
settlement on this build).

### Superseded mainnet builds (kept for the record)

- `0x2fC4180db7318F4364F6FC559A25359c9F537D3e`: deployed 2026-11-25 (tx `0x37683583…98fe7`, block 76,820,955, codehash `0x684a360f…d598ed`), verified on OKLink. Selector-fixed but settles through the third-party-submittable `transferWithAuthorization`, so it predates the front-run fix. Its live gasless payment evidence stays attached to it.
- `0xd63Ae612Cf9Acb9Ac8F7801eF68E8e71068E492c`: deployed 2026-11-20 (block 76,435,642, codehash `0x175bafd0c7ac2d363bedbde2ac17ee8b12d4cd3e565028588f7aa95050f0305d`). **Carries the gasless selector bug; do not use.** No link was ever created on it: `getLinksByCreator` is empty for the payee `0x7FCe520D881454EA234d371E1256B75843609b62`, payer `0x6256B90E4f36ee9e7A16cd29E7705dbdc539ec7b` and deployer `0x3f1004AAeD662227d535D794dA679110111a2FC4`, and a full-range event scan from its deployment to block 76,842,620 found no `LinkCreated`.

### How the three Pagos got here

On 2026-11-20 the full Tier-2 chain ran live on mainnet (processor created,
Split3 taped out as circuit 1, first Pago deployed against it). A mainnet-fork
rehearsal later caught the gasless selector bug, which a mock token had hidden.
The fix landed 2026-11-24 and was deployed 2026-11-25 against the same
processor and circuit. Then the signature front-run was found and fixed, and
the current build was deployed 2026-11-28, again pinned to the same processor
and circuit.

Every address and hash was read back from the chain: see
[`docs/FRONTEND-HANDOFF.md` §9](FRONTEND-HANDOFF.md), the Tier-2 receipts in
`docs/tier2-mainnet-*.json` (full run in `docs/tier2-mainnet-run.log`), and
[`docs/RESEARCH.md`](RESEARCH.md) §17, §19, §21.

The two bugs that forced the redeploys — and their failing-test output — are
in [`docs/BUG-HISTORY.md`](BUG-HISTORY.md).

---

## Testnet (chain 1952)

### Current deployment (2026-12-01, amount-threshold build)

Deployed 2026-12-01 from `script/Deploy.s.sol` with the amount-threshold
build — on this network Pago judges **circuit 2 (AmountAtLeast)** — and
exercised end to end the same day by `script/testnet-exercise.ps1`:

| Item | Value |
|---|---|
| **Pago (current)** | `0x51758C07fCe03F75F767B0AD7d279de2334e8396`, deployed 2026-12-01 |
| Deploy tx | `0x2116f09e876aa8033ee64c7c58c4649b7a2b8ccb1348e86fe20315524c5a7b69` (block 47,697,578) |
| Pin reference | `PAGO_PROCESSOR_CODEHASH=0xf488a12b3d3953d21643db18d27779dfa82c31d0ad2fa1ad51240aa077018119` — the MOCK stand-in's own runtime-code keccak, computed offline before the deploy and re-read equal on chain after it — with `PAGO_CIRCUIT_ID=2` |
| `evaluatorPinned()` | `true` — **MOCK-pinned**: leg 1 is the stand-in's codehash, not TapeOut hardware. Mainnet uses the recorded TapeOut references; the page never says a bare "pinned". |
| Processor stand-in | `0x035E3638a05a70CB32FA831be985DdFfb6CD8505` **(EVM, not hardware)**, 2,664 bytes, tx `0x28744341…8399` — serves Split3 as circuit 1 and AmountAtLeast as circuit 2 (`nextId()==3`) |
| Mock circuit beacon | `0x6E2B1D5734Fc196345E6DD9004b872D3cf3B01BA` **(MOCK)**, 240 bytes, tx `0x480e9b75…5ce` |
| pUSD **(MOCK)** | `0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed` (unchanged) |
| Circuit 2 read-backs | `circuitId()==2`, `circuitInfo(2) = (10 inputs, 1 output, 0 state, 16 NANDs)`, netlist 112 bytes, keccak `0x75bb900dfccf1f7ab81531ca661fbb92f54367e27f445a4bbc2facc0cd5afcae` |
| Pago runtime | 15,417 bytes; `receiveWithAuthorization` (`0x88b7ab63`) present, superseded selector (`0xcf092995`) absent |
| Deploy gas | ≈0.00027 OKB for the run |

**Exercise (2026-12-01) — same sound rule table on both links, only the
amount differs.** Both links carried the default `20/0/0` and the rule
`10/6/4` (50/30/20, sums to 20 steps on both), so the table's own
soundness was not the variable — the amount circuit alone selected or
rejected it:

- **Leg A `pago-261201-212835-a`** — 500,000,000 (500.00, exactly the
  threshold), ordinary payer path: create `0x6348f9e5…588` → approve
  `0x9b9e7d4a…70a5` → pay `0x4c3e2fa0…e5400` → claim `0x349263fc…373c284`.
  AmountAtLeast passed at 500 steps → **rule table paid**: payee
  248,750,000 of the 497,500,000 post-fee pool (10 of 20 steps).
- **Leg B `pago-261201-212835-b`** — 400,000,000 (400.00, 100 steps
  under), gasless path (payer signed off-chain, payee submitted): create
  `0x3035d6f2…5fccf` → `payWithAuthorization` `0xf5acc197…dd8c3` → claim
  `0x49bf2c9d…5379fcd`. 400 < 500 → **default table paid**: payee the
  whole 398,000,000 post-fee pool.

Verification: mint `0xaa3b0899…de0` (2,000.00 pUSD) → payee
**+646,750,000** (= 248,750,000 + 398,000,000), deployer −646,750,000,
Pago held 0, every delta sums to 0 — script PASS in `pinned` mode. Each
claim's own event records which table paid (`usedRuleSplit` true on leg A,
false on leg B), and the live e2e reads those events back through the page
(`e2e/specs/testnet/xlayer.testnet.spec.mjs`).

### Earlier testnet runs (superseded)

- `0x97266FBc85CD4AC33dF1A55154eF1Cb55465E23c` (2026-11-28 receive-fix
  source; links `pago-261128-131739-a` / `-b`) — exercised end to end
  ([RESEARCH §26](RESEARCH.md)): **leg A (receive path)** create
  `0xef3429fc…` → pay `0xbf9b7400…` → `0x4c3563e0…` → claim
  `0x68f71395…`; **leg B (ordinary path)** create `0xf80786d6…`, pay
  `0xc3d54d47…`, claim `0xe002be56…`. Payer deltas sum to 0,
  `evaluatorPinned()` true (MOCK stand-in `0xDEe9cA1a…`, beacon
  `0xd712BBA7…`), feeBps 50, feeAccount `0x3f1004AA…2FC4`.
- `0xa65118a1…` (links `pago-261125-020108-a` / `-b`) is the **selector post-fix proof** (rule-6 claim paid from the rule table, the other leg from the default; payee +1,492,500, payer −1,492,500, contract kept 0).
- `0xA4AA0B19…17bfF` is the **failure-path proof** (both claims fell to the default split).
- `0x36d212b8…` is history only: both sides shared the old `uint64` shape and only agreed with each other.

Where each copy came from, with deploy txs and codehashes:
[`docs/RESEARCH.md`](RESEARCH.md) §10–§15 (rule-6 fixes),
§18 (pin investigation), §26 (the 2026-11-28 deploy); the 2026-12-01
deploy and exercise are recorded in this file above, with the exercise
reproducible via `contracts-evm/script/testnet-exercise.ps1`.

---

## Mainnet — circuit 2 taped out (2026-12-02)

Under the amendment phrase `deploy to mainnet circuit 2` (recorded in
[MASTER_PROMPT](MASTER_PROMPT.md) as a 2026-12-01 amendment, given in full
as a whole message on 2026-12-02), **AmountAtLeast was taped out on our
mainnet processor as circuit 2**. Both circuits now sit on the same
mainnet hardware — Split3 as circuit 1, AmountAtLeast as circuit 2.

Scope deliberately **not** taken: the page stays on the current mainnet
Pago (`0xE0cB4eef…`, which judges Split3 as circuit 1), the demo link
`pago-261129-demo01` is untouched, and `config.js` is untouched. The
phrase also covered the Pago that would judge circuit 2
(`PAGO_CIRCUIT_ID=2`); that leg was sent later the same day, under the
same phrase given in full — recorded in the next section.

**Cost: ≈$0.20 actual** — 0.01 BEM ($0.084 at $8.41/BEM) + 0.001307875660393783
OKB ($0.114 at $86.76/OKB, of which 0.0013 is the tape-out fee, the rest
gas for three transactions). Nothing was bought: the deployer's existing
balances covered it (BEM 0.022 → 0.012, OKB 0.008294 → 0.006986).

Transactions (deployer `0x3f1004AA…2FC4`, chain 196, 2026-12-02):

| Step | Tx | Block |
|---|---|---|
| approve exactly 0.01 BEM → transistors | `0x1d3c6ea0bdd5002475fbd5b754d5b84256faf29c2654a275151de7cc42c11fed` | 77,397,097 |
| mint 16 × id-0 transistors (0.01 BEM; gate price 0, flat protocol fee) | `0x58adeb6a6dd60084a86fdb68197f73096ca2a698c3daa91580861afeb177d64e` | 77,397,119 |
| `tapeout(112-byte AmountAtLeast netlist, 10, 1)` with 0.0013 OKB fee | `0x6d1f890c84c6fe25a1e950e83bc48757f94e3b2a051507cfb4508616130f2454` | 77,397,200 |

Read-backs, all live on chain 196 after the tape-out:

- `circuitInfo(2)` = **(10, 1, 0, 16)** — 10 inputs, 1 output, 0 state, 16 NANDs
- `netlist(2)` is byte-identical to the netlist fixture (programmatically
  compared), keccak `0x75bb900d…afcae` — the same hash `config.js` records
- `nextId()` = **2** — note: on this implementation `nextId()` is the
  circuit *count*, not the next id to be assigned (processor #340, which
  holds exactly circuit 1, also answers 1); it reads 2 now that two
  circuits exist
- transistor balance = 0 — 16 minted, 16 burned, one per NAND
- processor shell codehash unchanged: `0x8c799a18…db545` (tape-out writes
  state behind the proxy, never the shell)

Gotcha for the record: the live `tapeout` selector is
`tapeout(bytes,uint32,uint32)` — `tapeout(bytes,uint256,uint256)` reverts
at gas estimation (the tier-2 run log and `ForkPin.t.sol` both use the
uint32 form).

The fork rehearsal that predicted this exact sequence (mint → tape-out →
read-backs, id 2) is `contracts-evm/test/ForkPin.t.sol`
`_tapeOutAmountAtLeast()`; read-only pre-checks and reads use `cast call`
against `https://rpc.xlayer.tech`.

---

## Mainnet — circuit-2 Pago deployed (2026-12-02)

The second leg of `deploy to mainnet circuit 2` (given in full as a
whole message on 2026-12-02): a Pago that judges **AmountAtLeast as
circuit 2**, deployed on chain 196 by `script/DeployCircuit2.s.sol` —
one transaction, no mint/buy/swap, because the hardware already existed.

| | |
|---|---|
| **Pago (circuit 2)** | `0x5c464E4f392187035B380445663c7C0cdB94D4C9` |
| Deploy tx | `0xd61973c219c495969e479d03e8613168120652dd5ce4061c3c6ac2a3bc857101` (block 77,408,239, status 1, 3,573,553 gas) |
| Cost | 0.0000715 OKB ≈ **$0.006** actual (deployer 0.006986 → 0.006915 OKB; nothing bought) |
| Code size | 15,417 bytes |
| Verification | OKLink **"Contract source code verified"** (2026-12-02, solc v0.8.28+commit.7893614a, optimizer 200 runs, MIT) — inputs and the three pre-submit proofs in [`verify-oklink/SUBMIT-circuit2.md`](../contracts-evm/verify-oklink/SUBMIT-circuit2.md), screenshot `docs/screenshots/oklink-verified-mainnet-circuit2.jpeg` |
| Pairing | processor `0xDd6BB6fb…c2f4`, `circuitId = 2`, fee 50 bps → `0x7FCe520D…09b62`, USD₮0 + USDG at 6 decimals, unpinned cap 10,000 tokens |

Preflight ran read-only before the transaction existed (shell codehash,
`circuitInfo(2)` = (10,1,0,16), 112-byte netlist, beacon → implementation
codehash, both tokens' decimals) and every check passed; after deploy,
live reads confirmed `circuitId() = 2` and `evaluatorPinned() = true` —
rule 6's two-leg check passes from the first block, so no link ever runs
unpinned-capped.

Both verdict sides are proven against this exact circuit by
`contracts-evm/test/Circuit2Fork.t.sol` (fork of chain 196, real
processor state, money faked with `deal`): 400 USD₮0 → circuit refuses →
the default table pays; 500 USD₮0 → circuit accepts → the 50/30/20 rule
table pays; the link stores the netlist's real identity; and the exact
live shape below — 0.1 USD₮0 = 0 steps — → the default table pays. The
suite's two tables are **disjoint** (no address appears in both), so
each claim's transfer log names the table the verdict picked. 4/4
passing.

Scope of the deploy phrase, same as the tape-out section above: the page
stays on `0xE0cB4eef…`, and `config.js` and the demo link
`pago-261129-demo01` are untouched. The payment itself was authorised
separately and ran on this contract — recorded next.

---

## Mainnet — circuit-2 demo payment (2026-12-02)

The authorised `send mainnet demo payment` (given in full as a whole
message on 2026-12-02) ran one end-to-end payment on the circuit-2 Pago
with **disjoint payees**, so one mainnet claim's transfer log genuinely
depends on the circuit's verdict — the flaw in `pago-261129-demo01`,
whose two tables named the payee in every seat.

| | |
|---|---|
| Link | `pago-261202-c2demo01`, key `0xf557058d5205e93a15d23ef65c59495aa8478109e805c4416ecac593874a0e05` |
| Amount | 100,000 base units = **0.1 USD₮0** → 0 whole-token steps → under the taped 500 → circuit refuses |
| Default table | `20/0/0` → fee wallet `0x7FCe520D…09b62` alone (100%) |
| Rule table | `10/10/0` → deployer `0x3f1004AA…2FC4` 50%, payer `0x6256B90E…39ec7b` 50%, `0x0` 0% — shares no address with the default table |

Six transactions, each simulated before broadcast, all status 1:

| # | What | Tx |
|---|---|---|
| 1 | fee wallet → payer 100,000 USD₮0 (the payer held none; the fee wallet advanced the money it would get back at claim) | [`0xfe1984ec…f0f92`](https://www.oklink.com/xlayer/tx/0xfe1984ec4ffb8293c4e0511cad99ac9fe7747f6442e05ee641794057961f0f92) |
| 2 | deployer → payer 0.001 OKB (the payer held no gas) | [`0x3bfb8563…049a68`](https://www.oklink.com/xlayer/tx/0x3bfb856336aa9ad7e03eaccbd58903e1dcb51a137102de3ef132544144049a68) |
| 3 | deployer `createLink` — both tables fixed, netlist hash read from the processor | [`0x3ea45874…f49c2`](https://www.oklink.com/xlayer/tx/0x3ea45874b54df8fe6507135f6c5344bcc4a7d605f1d4ee10ce6d9cf8119f49c2) |
| 4 | payer `approve(pago, 100000)` | [`0x280151c6…643a8`](https://www.oklink.com/xlayer/tx/0x280151c61115d6b1e0ca218efdb9ced9cfffe8de30c4692f4f82d4899ab643a8) |
| 5 | payer `pay(id, 100000, termsHash)` — `termsHash` read after create, before pay | [`0x6973a905…25075`](https://www.oklink.com/xlayer/tx/0x6973a905aef8d4d1cbac86afaf99fc3d29d7d8acd8ae4f6a1140635fe4025075) |
| 6 | deployer `claim(id)` → `LinkClaimed(key, 99500, 500, false)` | [`0xeb7fdf08…e9862`](https://www.oklink.com/xlayer/tx/0xeb7fdf08abfcc15ca46807811ac3a88823d05f1d8050ce903ef95fc5f0ea9862) |

Read back from the chain after the claim:

- `LinkClaimed(…, 99500, 500, false)` — 0 steps, so the circuit refused,
  `usedRuleSplit=false`, and the **default table paid**;
- the claim's transfer log holds exactly two USD₮0 transfers, both
  Pago → fee wallet: 500 (the fee) and 99,500 (the payout). **Neither
  rule seat received a single unit** — deployer still 15,471 USD₮0,
  payer 0 — so the log names the table the verdict picked;
- fee wallet 100,500 → 100,500: the 0.1 USD₮0 round-trips exactly
  (99,500 payout + 500 fee), escrow holds 0, link status = claimed;
- `getLink` returns both tables exactly as created and netlist hash
  `0x75bb900d…fcae` — the processor's real 112-byte AmountAtLeast
  netlist, the same identity the fork suite asserts.

Cost: 941,956 gas across the six transactions at 0.02 gwei ≈ 0.000019
OKB ≈ **$0.002** actual, plus the 0.001 OKB gas top-up the payer still
holds; nothing bought, no token swapped. The 0.1 USD₮0 is the demo's own
money and ends back in the fee wallet.

**Not exercised with real funds: the accept side of this link** (rule
table pays) — it needs ≥ 500 USD₮0 ≈ $500, far beyond the demo budget.
Both sides are covered instead by `Circuit2Fork.t.sol` (4/4 on real
mainnet state) and the testnet pair `pago-261201-212835-a`/`-b`.

---

## Mainnet — Split3 rule pays two wallets (2026-12-03)

The authorised `send mainnet demo payment` (given in full as a whole
message on 2026-12-03) ran one end-to-end payment on the **public app's
mainnet Pago** (`0xE0cB4eef…`, circuit 1) with tables that share no
address — closing the one gap `pago-261129-demo01` left open: a mainnet
claim whose verdict selects a rule table that pays **two different
wallets** with real money.

| | |
|---|---|
| Link | `pago-261203-splitdemo01`, key `0xe493dcc92e5a798c4902b8f81e2b108efdad054c0257d9ed98abf6053facfcd2` |
| Amount | 100,000 base units = **0.1 USD₮0** — Split3 judges only the shares, so the amount does not affect the verdict |
| Default table | `20/0/0` → fee wallet `0x7FCe520D…09b62` alone (100%) |
| Rule table | `10/10/0` → deployer `0x3f1004AA…2FC4` 50%, payer `0x6256B90E…39ec7b` 50%, `0x0` 0% — shares no address with the default table |
| Creator / payer | deployer `0x3f1004AA…2FC4` / payer `0x6256B90E…39ec7b` (the payer's 100,000 USD₮0 was advanced by the fee wallet, as in the circuit-2 demo) |

Five transactions, each simulated before broadcast, all status 1
(created 17:29:25, paid 17:30:46, claimed 17:31:26 UTC):

| # | What | Tx |
|---|---|---|
| 1 | fee wallet → payer 100,000 USD₮0 (the advance) | [`0x129061be…2fce4`](https://www.oklink.com/xlayer/tx/0x129061beb1a60e0aaf0289ad354576c44d1758452e6f5e66fd8e4908f7b2fce4) |
| 2 | deployer `createLink` — both tables fixed, netlist hash read from the processor | [`0x9e0426f9…5dc9d`](https://www.oklink.com/xlayer/tx/0x9e0426f9a83321ea76d918cb30470e50a35844a0d719bb23c3eb154072b5dc9d) |
| 3 | payer `approve(pago, 100000)` | [`0x8d469932…640c9`](https://www.oklink.com/xlayer/tx/0x8d469932f2f57a266235394b0a379bbbc74c03c23357f060c242e931940640c9) |
| 4 | payer `pay(id, 100000, termsHash)` — `termsHash` read after create, before pay | [`0xbb8d6468…98675`](https://www.oklink.com/xlayer/tx/0xbb8d64688b6348ba43c3657d814fa460e4f678b4421c916010a6695999898675) |
| 5 | deployer `claim(id)` → `LinkClaimed(key, 99500, 500, true)` | [`0xf4b4d0b2…8d31`](https://www.oklink.com/xlayer/tx/0xf4b4d0b2330c4dc709cfd938529bb0b3ca3b7faa645d1b06764a6998ec7d8d31) |

Read back from the chain after the claim:

- `LinkClaimed(…, 99500, 500, true)` — Split3 accepted the rule table,
  `usedRuleSplit=true`;
- the claim's transfer log holds **three** USD₮0 transfers to **three
  different wallets**: 49,750 → deployer, 49,750 → payer (the rule
  table's two seats) and 500 → the fee wallet (the fee). The default
  table's payout seat received nothing — the log names the table the
  verdict picked;
- balances after: deployer 15,471 → 65,221, payer 0 → 49,750, fee
  wallet 101,500 → 2,000 (−100,000 advance +500 fee); escrow 0, link
  status = claimed; the three balances plus escrow sum to exactly the
  pre-run total;
- `getLink` returns both tables exactly as created and netlist hash
  `0xa593ea65…343f` — the processor's real Split3 netlist, the same
  identity the fork suite asserts.

Cost: 1,315,402 gas across the five transactions at 0.02 gwei ≈
0.0000263 OKB ≈ **$0.0023** actual — inside the $0.01 quoted in dollars
before anything was sent; nothing bought, no token swapped. The 0.1
USD₮0 is the demo's own money, redistributed across the author's
wallets (the 0.0005 USD₮0 fee returned to the fee wallet that paid it).

---

## Related records

- [`docs/BUG-HISTORY.md`](BUG-HISTORY.md): the two bugs found after launch, with failing test output and selectors
- [`docs/RESEARCH.md`](RESEARCH.md): the full build record; §21 current-build deploy receipt, §22 and §27 gasless settlements, §26 receive-fix deploy + OKLink verification
- `docs/tier2-mainnet-*.json` / `docs/tier2-mainnet-run.log`: the Tier-2 mainnet run (processor → tapeout → Pago)
- [`docs/FRONTEND-HANDOFF.md`](FRONTEND-HANDOFF.md) §9: verified read-backs the frontend pins against
