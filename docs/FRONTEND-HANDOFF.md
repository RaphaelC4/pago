# Frontend handoff — Pago on X Layer

Everything the frontend work needs, with the evidence for each value. Written
after the Tier 2 mainnet deploy (commit `0e54ddb`, 2026-11-20) so nothing here
has to be re-derived. Each line says where it came from: **read back** means a
live call answered during the mainnet run or right after it; **bytecode** means
the selector was matched inside the deployed runtime code (`63<selector>`
present) on that chain; **config** means it is a fixed parameter.

## 1. Network blocks

`frontend/config.js`, `XLAYER.pago.mainnet` carries this block (set for the
2026-11-28 receive-fix deploy, RESEARCH §26). The testnet block was also
refreshed to the 2026-11-28 testnet deploy.

| Key | Mainnet value | Evidence |
|---|---|---|
| `chainId` | `196` | read back (deploy run) |
| `rpc` | `https://rpc.xlayer.tech` (alt `https://xlayerrpc.okx.com`) | config |
| `explorer` | `https://www.oklink.com/xlayer` | config |
| `pago` | `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` — **current build, receive-fix (front-run) deploy live since 2026-11-28, source verified on OKLink (2026-11-29), and the 2026-11-29 0.1 USD₮0 gasless settlement settled through it (RESEARCH §27); superseded `0x2fC4180d…7D3e` (2026-11-25 selector-fixed build, has the earlier 0.1 USD₮0 gasless settlement) and `0xd63Ae612…492c` (selector bug, no link ever created on it)** | read back: receipt status `0x1`, block 77,067,066 (2026-11-28 03:21:42 UTC), tx `0x80b8b631ea0b2b9b62237348a54e9d88faa863cb02b770bbd3a8ec8726915db1`, runtime codehash `0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5` == pre-send prediction (RESEARCH §26) |
| `token` | **two** tokens (this deployment accepts both) | read back: `isTokenAllowed` true for each |
| USD₮0 | `0x779Ded0c9e1022225f8E0630b35a9b54bE713736`, 6 decimals, EIP-3009 | read back: `isTokenAllowed` true, `expectedDecimals` 6; EIP-3009 proven Phase 0 (RESEARCH §8) |
| USDG | `0x4ae46a509F6b1D9056937BA4500cb143933D2dc8`, 6 decimals, EIP-3009 (diamond) | same; both tokens implement the **fixed** selector `0xcf092995`, not Pago's old `0xd8fde8d5`, and `receiveWithAuthorization` `0x88b7ab63` — the receive is what Pago settles through as of 2026-11-28 (front-run fix) |
| `feeBps` | `50` (0.5%) | read back: `feeBps()` = 50 |
| `feeAccount` | `0x7FCe520D881454EA234d371E1256B75843609b62` | read back: `feeAccount()` |
| `unpinnedCap` | `10_000_000_000` per token (10,000 at 6 decimals) | read back: `MAX_LINK_AMOUNT_UNPINNED(token)` for both |
| `deployer` | `0x3f1004AAeD662227d535D794dA679110111a2FC4` | keystore `pago-deployer`, nonce 12 after deploy |
| `payee` | `0x7FCe520D881454EA234d371E1256B75843609b62` | keystore `pago-payee` |
| `tokenIsMock` | **omit / false** — these are real stablecoins | config |
| `networkLabel` | `"X Layer mainnet"` | — |

Testnet block keeps `tokenIsMock: true`, label `"X Layer testnet"`.

## 2. The rule path on mainnet (no MOCK anywhere)

| Key | Value | Evidence |
|---|---|---|
| processor (circuits) | `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4` | read back: `processor()` on Pago; codehash `0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545` == recorded TapeOut shell (read back) |
| transistors | `0x96bCbd899f9D422b7051C492213DBEC68699B798` | read back: capability probe, `mintPrice()` 0, `protocolFee()` 1000000 |
| `circuitId` | `1` | read back: tape-out returned 1; `netlist(1)` served the 728-byte Split3 netlist byte-for-byte |
| netlist keccak | `0xa593ea65a0b457237eb079b0e51f27911b3bd5c70653108796ef540848fb343f` | read back: hash of served bytes == hash of `script/split3-netlist.hex` |
| shape | 15 inputs, 1 output, 104 NANDs, shares in 500 bps steps, `SPLIT_STEPS = 20` | config / contract |
| `evaluatorPinned` | **true** | read back on mainnet: real two-leg check (§18) against recorded shell + beacon `0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C` + impl `0x977f217887E085D298Cb3819cDAD5A0ee35F29B2` / `0x7a15c353…1b30` |

Because `evaluatorPinned()` is true on mainnet, the unpinned cap is **stored
but not enforced** there (contract enforces it only while the flag is false).
The page must say which state it is showing, same honesty rule as testnet.

Testnet keeps its current labels: processor stand-in **(EVM stand-in, not
hardware)**, mock beacon **(MOCK)**, and the required sentence *"testnet pin
reference is the MOCK stand-in; mainnet uses the recorded TapeOut references."*
Never a bare "pinned" on testnet. On mainnet the rule path is the real
circuit — **no MOCK label on any mainnet surface**.

## 3. Selectors — two in `abi.js` are stale

Verified with `63<selector>` present in the deployed runtime code of **both**
mainnet Pago and testnet Pago (they share one dispatcher):

| Function | Selector | Status |
|---|---|---|
| `createLink(string,uint256,address,string,uint64,(address[3],uint8[3]),(address[3],uint8[3]))` | `0x6c5b7a11` | **current `0x167f1e66` is WRONG** — absent from both chains (old 5-param form is gone) |
| `pay(string,uint256,bytes32)` | `0x8032337c` | **current `0x901c5953` is WRONG** — absent from both chains (2-param form is gone) |
| `payWithAuthorization(string,address,uint256,uint64,uint64,bytes32,bytes,bytes32)` | `0x69c1372a` | correct — in `abi.js`, calldata built by `frontend/gasless.js` (the pay card's gasless path) |
| `termsHash(string)` | `0xe93341c4` | correct — in `abi.js`, required by both pay paths |
| `evaluatorPinned()` | `0xca24c8f4` | correct — in `abi.js` |
| `MAX_LINK_AMOUNT_UNPINNED(address)` | `0x7754d140` | correct — in `abi.js` |
| `claim(string)` | `0xf3fe12c9` | correct |
| `cancelLink(string)` | `0xc49dc85c` | correct |
| `getLink(string)` | `0x7476452a` | correct |
| `getLinksByCreator(address)` | `0x4afe4a95` | correct |
| `linkCountByCreator(address)` | `0xc0f27021` | correct |
| `linkExists(string)` | `0xa34cc22b` | correct |
| `feeBps()` | `0x24a9d853` | correct |
| `isTokenAllowed(address)` | `0xf9eaee0d` | correct |

`frontend/test/abi.test.mjs` pins these — update it together with `abi.js`.

## 4. ABI struct changes

`Link` grew by three trailing fields (both chains' `getLink` now returns them;
the old 12-field decoder will misread the struct):

```
… existing 12 fields …
defaultSplit  (address[3] recipients, uint8[3] shares)   // Split tuple
ruleSplit     (address[3] recipients, uint8[3] shares)   // Split tuple
netlistHash   bytes32                                    // keccak of netlist read at create
```

`Split` wire format: two static members — `address[3]` then `uint8[3]`, each
element its own 32-byte word. Shares are **steps** where 20 steps = 100%
(`SPLIT_STEPS = 20`, `shareStepBps = 500` → 1 step = 5%). A default table must
sum to exactly 20; a rule table's shares must each be 0–31 (5-bit fields); its
sum is the circuit's verdict and is deliberately not checked at creation.

## 5. Pay flow (rule 4)

1. Read the link (`getLink`).
2. Fetch consent hash from the chain: `termsHash(linkId)` → `bytes32`
   (`0xe93341c4`). It is `keccak256(abi.encode(linkId, amount, token,
   description, expiresAt, defaultSplit, ruleSplit, FEE_BPS, feeAccount,
   netlistHash, processor, circuitId))` — everything the payment is bound to.
3. Send `pay(linkId, amount, expectedTermsHash)` = selector `0x8032337c`.

**Wording rule (rule 4):** the terms hash binds the payer to the terms
*recorded onchain*. Never write that it proves what the payer saw on screen.

Gasless variant `payWithAuthorization` (`0x69c1372a`) takes the same
`expectedTermsHash` as its last argument; nonce comes from
`authorizationNonce(linkKeyOf(linkId), payer)`.

## 6. Create flow

`createLink` now takes both split tables — presets proven by
`script/testnet-exercise.ps1` (both legs ran live on testnet):

```
default: [payee, 0x0, 0x0], shares [20, 0, 0]      // payee 100%, sums to 20
rule:    [payee, X, X],     shares sum ≤ …         // 0–31 per seat; circuit judges the sum
```

Validation the contract enforces (mirror in the form's errors): link id 4–64
chars; amount > 0; description 1–280 chars, not blank; expiry in chain time
(`nowMs()`, not the browser clock); unique id; default sum == 20 with honest
seats (zero share ⇔ zero recipient); rule shares 0–31 with honest seats; while
`evaluatorPinned()` is false, `amount <= MAX_LINK_AMOUNT_UNPINNED[token]`.

## 7. Pay card — required content before the payer pays

Show, from the link's own stored fields:

1. **The rule** — what the Split3 circuit judges (the rule table's three
   shares, the circuit identity `netlistHash`, processor `0xDd6BB6fb…`,
   `circuitId 1` on mainnet).
2. **The default split** — the stored default table, seat by seat.
3. **The cap** — `MAX_LINK_AMOUNT_UNPINNED[token]` = 10000000000, labelled
   with whether it is being *enforced* right now (enforced only while
   `evaluatorPinned()` is false; on mainnet it is true, so stored-not-enforced).
4. The sentence, verbatim: **"If the rule check fails at payout time, this
   default split applies instead"**.

**Amendment (one-recipient links).** Every pay card must show these details
before payment. For a one-recipient link — both the rule and the default
table pay 100% to the same seat-1 destination, nothing to seats 2 and 3 —
the card shows one plain line above the invoice table, **"No split. The full amount,
minus the 0.5% fee, goes to \<payee address\>."**, under it the small line
**"The rule check can't change where this money goes."**, and the details
above may be collapsed into a **"Payment details"** section (one click
away, collapsed by default, always visible before the Pay button). For those
links the details may be collapsed, but they must be present and must not
be removed from the page. Multi-recipient links are unchanged: they show the
full rule card as it renders today.

## 8. Labels and honesty rules

- Network chip / footer: **"X Layer mainnet"** when the page runs on chain 196,
  **"X Layer testnet"** on 1952. Never a bare "testnet" on the mainnet build.
- MOCK labels (`pUSD (MOCK)`, the MOCK badge, faucet button, "fake money"
  note) appear **only** where `tokenIsMock` is true — testnet. Mainnet shows
  `USD₮0` / `USDG` as allowlisted stablecoins.
- **Say nothing about being audited.** The current testnet footer carries
  `… · not audited · …` — that line must go, not be reworded.
- The receipt sentence in `frontend/receipt.js` is NEAR-specific
  (`"Payment delivered and verified on NEAR"`) — the X Layer page needs its own
  honest sentence; don't reuse the NEAR one.
- **Gasless on mainnet is proven — claim it exactly that far, no further.**
  The 0.1 USD₮0 gasless payment settled on **2026-11-29 through the current
  Pago `0xE0cB4eef…9eDC0`** with the payer spending zero OKB
  (`docs/RESEARCH.md` §27; create `0xbfb33c65…11a3`, gasless pay
  `0xff17555c…97b3`, claim `0x275f6dd9…47ec`, all status 1) — that is the
  front-run-fix build, settling through `receiveWithAuthorization`. An
  earlier one settled on 2026-11-25 through the predecessor
  `0x2fC4180d…7D3e` (§22) and stays attached to that build; the pay card's
  *Sign payment authorization* button was clicked through in a browser on
  mainnet against **that** build — relay tx `0xda916130…fd51d`, status 1.
  **The browser path has not been exercised against `0xE0cB4eef…`** — the
  2026-11-29 settlement above was built and submitted with `cast`, not by
  the page. The selector bug (`uint64` window args →
  `0xd8fde8d5`) belongs to the superseded `0xd63Ae612…492c`, which carries
  it and never had a link created on it. The page offers both
  payer paths: gasless sign/submit beside the ordinary `approve` + `pay`
  fallback. Do not claim more than that — no relay service exists, and the
  UI keeps a signed draft with the account that signed it (the contract,
  not the page, is what accepts a relay from anyone). Full record:
  `README.md` "The gasless selector bug and its fix".
- **The front-run fix IS deployed (2026-11-28).** The source and this
  frontend pair `receiveWithAuthorization` (`0x88b7ab63`): the wallet signs
  `ReceiveWithAuthorization`, and only Pago — the recipient — can submit
  it to the token, so an observer of the signature cannot spend it
  (`README.md` "The signature front-run and its fix"). That pairing went
  live together on 2026-11-28: contract `0xE0cB4eef…9eDC0` (deploy tx
  `0x80b8b631…5db1`, source verified on OKLink) and the deployed site's
  pinned address (RESEARCH §26). A receive-signed authorization sent to the
  predecessor `0x2fC4180d…7D3e` would revert at the token, so a
  receive-signed settlement exists only on `0xE0cB4eef…9eDC0` — proven live
  by the 2026-11-29 demo (RESEARCH §27). The ordinary `pay()` path is
  unaffected.

## 9. README verification marks

Mark an address **verified** in `README.md` only where a read-back proved it.
Currently proven (safe to mark): Pago (code + codehash), USD₮0, USDG, fee
account, processor + its codehash, transistors, factory (`cpuCount` 437,
`deployFee` 1e7), beacon, implementation (+ codehash), both caps, `feeBps`,
`evaluatorPinned`, netlist identity. Everything else stays unmarked until a
call answers.

**OKLink source verification:** the current Pago `0xE0cB4eef…9eDC0` was
verified on 2026-11-29 — the explorer shows "Contract source code
verified" (solc v0.8.28+commit.7893614a, optimizer 200, MIT), and the
README claims it only after the explorer shows it, per the rule below.
Its predecessor `0x2fC4…537D3e` was verified on 2026-11-25 on the same
terms. The superseded `0xd63Ae612…492c` is deliberately left unverified:
it carries the selector bug and no payment link was ever created on it.
Nothing in the repo may claim explorer verification before the explorer
shows it.

**Re-confirmed 2026-11-27.** OKLink's own address-status API, fired by its
page in a live browser session, returns `"verifyStatus":"verified"` for the
then-current Pago together with `contractCreator 0x3f1004aa…a2fc4` and
`contractCreateTxHash 0x37683583…98fe7` — both matching the README; the
compiler details above are the 2026-11-25 read and were not re-fetched. The
same session re-ran every `cast` command the README prints, verbatim as
written (mainnet + testnet `evaluatorPinned()`, all five beacon-binding
steps), and re-read every address, codehash, selector, `DOMAIN_SEPARATOR`
and click-through tx hash against live state: all match, except one README
sentence that attributed the mock's `digestOf` selector `0x91d26f16` to the
real tokens — corrected (USDG answers `FacetNotFound`, USD₮0 reverts, the
mock returns the digest). The superseded contract's status page timed out
on this date and was not re-read; no repo claim depends on it.

## 10. Commands

```text
# frontend unit tests (from repo root)
Get-ChildItem frontend\test\*.test.mjs | %{ node $_.FullName }

# local preview (ES modules need http, not file://)
cd frontend && python -m http.server 8321     # → http://localhost:8321/xlayer.html

# e2e Journey D (from e2e/, never in parallel with other e2e runs)
npx playwright test --project=testnet
# spec: e2e/specs/testnet/xlayer.testnet.spec.mjs, CLAIMED_LINK = "pago-261128-131739-b"
```

Journey D must pass before the demo video. Testnet and mainnet caps are
separate config values — never share one between the blocks.

## 11. The public prover (`#prove/<linkId>`)

Anyone — no wallet, no account, nothing signed — can replay every vector of
a link's circuit in the browser and compare each answer with the live
processor. Read-only end to end: unsigned `eth_call`s only, nothing written.

**Where it lives**

| Piece | File |
|---|---|
| TAP-02 decoder / validator / simulator | `frontend/tap02.js` |
| orchestration, encoders, batching, gates | `frontend/prove.js` |
| route, card, verdict markup | `frontend/xlayer.js` (`route()` `prove/` branch, `proveUrlFor`, `renderProve`) |
| panel + styles (`#panel-prove`, `.prove-*`) | `frontend/xlayer.html` |
| entry row on the pay card | `.prove-entry` in `renderPay` — "Prove the rules" |
| tests | `frontend/test/tap02.test.mjs` (342), `frontend/test/prove.test.mjs` (58) |
| fixtures | `frontend/test/fixtures/tap02-vectors.json`, `split3-netlist.hex` |

**Two entry points, both wallet-free:** the pay card's *Prove the rules*
row (a `#prove/<id>` link, present in every link state), and the hash route
itself — which shows identity plus a **start button**; the ~1,600 unsigned
reads of a full run only fire on click, never on page load.

**What the card states before the run** (all of it is what makes the final
number mean something):

- link id, **full processor address**, `#circuitId · shape`, **full
  netlist hash**, and the keccak check — `Pago.linkKeyOf` rehashes the
  processor's own netlist *on chain* and compares it to the link's stored
  hash;
- **"processor on OKLink"** row — `${NET.explorer}/address/<processor>`
  (`https://www.oklink.com/xlayer`), the OKX/OKLink reference for the exact
  processor under test;
- the live `evaluatorPinned()` verdict; a failed pin never blocks the run,
  it is printed in the contract's own words: **"processor pin currently
  failed – default split would be used"**;
- the honest label: `Split3 · combinational`, or `sequential circuit`.

**Verdict semantics — claim exactly as far as the evidence goes:**

| Status | Shown |
|---|---|
| `ok`, 0 mismatches | `X of X transitions match on <network>.` + caveats (keccak / cross-check / pin, when false) |
| `ok`, disagreements | count + first 25 mismatch rows (input bits, browser vs chain, why) |
| `refused` | verbatim `res.reason` + the kind line — e.g. a sequential circuit is refused with `sequential circuit — step() ABI not confirmed; refusing to guess`, or, once `step()` answers, with `step() answered: newState …, outputs …` and the transition count `2^(nState+nIn)` |
| `cancelled` | `Stopped after X of Y` — claims nothing about unchecked vectors |
| `error` | the reason, no verdict |

Caps: `MAX_INPUT_BITS = 20` (>20 refused with the size named),
`MAX_REPORTED_MISMATCHES = 25` (count stays exact, only these are stored).

**Batch geometry (measured live):** `EVALS_PER_AGG = 100` (one `eth_call`
caps at 50,000,000 gas; 200 → `-32003 out of gas`), `AGGS_PER_BATCH = 10`
(JSON-RPC batch cap → `-32014`), so `VECTORS_PER_ROUND = 1,000` ≈ 4.7s.
The prover auto-halves `perAgg` if the endpoint disagrees. Multicall3
`0xcA11bde05977b3631167028862bE2a173976CA11` is the batch transport.

**Live evidence (2026-11-29, mainnet):** `#prove/pago-261129-demo01`
— **32,768 of 32,768 transitions match on X Layer mainnet**, 0
disagreements, 33 round trips, 284s, 100 vectors per call;
`hashMatches` / `crossChecked` / `pinned` all true. The same run also
passed from the CLI (138,382 ms) before the UI existed.

**Honesty rules:** never show "match" for a partial or refused run; never
round a mismatch away; label combinational vs sequential explicitly; show
the exact processor address, circuit id and netlist hash; if the pin check
fails, the prover still runs but must say the sentence above. The simulator
is validated against the official TAP-02 vector set (SHA-256
`1a02f5cf991c130a22dc6cc6ee93d0f8fe0720afed081665fa8b8018aefd203b`) —
it is the browser's independent implementation, never a copy of the
chain's answers (the prove tests assert that: the fake chain answers from
a plain Solidity rule, never from `tap02.js`).
