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

### Current deployment (2026-11-28, receive-fix source)

Redeployed 2026-11-28 from the receive-fix source and exercised end to end
([RESEARCH §26](RESEARCH.md)):

- Pago `0x97266FBc85CD4AC33dF1A55154eF1Cb55465E23c`, pinned with `PAGO_PROCESSOR_CODEHASH=0x250c2eab…108b`
- pUSD **(MOCK)** `0xFC3386c013C3de99aFB6Bcb777DcF1Cc5d6C97ed`, processor stand-in **(EVM, not hardware)** `0xDEe9cA1a79878A70e0aBAE2180bd898D7384Ea09`, mock circuit beacon **(MOCK)** `0xd712BBA75788813a32ccb7086D01c00C33281797`
- The testnet pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut references. The page never says a bare "pinned".
- **Leg A (receive path):** create `0xef3429fc…` → pay `0xbf9b7400…` → `0x4c3563e0…` → claim `0x68f71395…`. **Leg B (ordinary path):** create `0xf80786d6…`, pay `0xc3d54d47…`, claim `0xe002be56…`. Payer deltas sum to **0**. `evaluatorPinned()` true, feeBps 50, feeAccount `0x3f1004AA…2FC4`.

### Earlier testnet runs (superseded)

- `0xa65118a1…` (links `pago-261125-020108-a` / `-b`) is the **selector post-fix proof** (rule-6 claim paid from the rule table, the other leg from the default; payee +1,492,500, payer −1,492,500, contract kept 0).
- `0xA4AA0B19…17bfF` is the **failure-path proof** (both claims fell to the default split).
- `0x36d212b8…` is history only: both sides shared the old `uint64` shape and only agreed with each other.

Where each copy came from, with deploy txs and codehashes:
[`docs/RESEARCH.md`](RESEARCH.md) §10–§15 (rule-6 fixes),
§18 (pin investigation), §26.3 (the current deploy).

---

## Related records

- [`docs/BUG-HISTORY.md`](BUG-HISTORY.md): the two bugs found after launch, with failing test output and selectors
- [`docs/RESEARCH.md`](RESEARCH.md): the full build record; §21 current-build deploy receipt, §22 and §27 gasless settlements, §26 receive-fix deploy + OKLink verification
- `docs/tier2-mainnet-*.json` / `docs/tier2-mainnet-run.log`: the Tier-2 mainnet run (processor → tapeout → Pago)
- [`docs/FRONTEND-HANDOFF.md`](FRONTEND-HANDOFF.md) §9: verified read-backs the frontend pins against
