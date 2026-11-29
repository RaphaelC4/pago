# OKLink verification — mainnet Pago (receive-fix build)

Contract: **`0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`** (X Layer mainnet)
Form: <https://www.oklink.com/x-layer/evm/verify-contract-preliminary>
Deploy: tx `0x80b8b631ea0b2b9b62237348a54e9d88faa863cb02b770bbd3a8ec8726915db1`,
block 77,067,066 (RESEARCH §26).

The files for the superseded build (`Pago.input.json`,
`Pago.constructor-args.txt`, `Pago.flat.sol`, `SUBMIT.md`) are the record for
`0x2fC4180d…7D3e` and must not be edited. This file and the `Pago-receive.*`
inputs belong to the current contract.

## Why these inputs are correct

- Compiler: **solc 0.8.28+commit.7893614a**, optimizer **enabled, 200 runs**,
  evmVersion **prague**, metadata bytecodeHash **ipfs** (from `foundry.toml`;
  the JSON's `settings` carry the same values as the old build's input —
  optimizer object and metadata block compare equal, the only differences are
  forge-version bookkeeping: an extra empty `libraries: {}`, `viaIR: false`
  made explicit, and a wider `outputSelection`).
- `Pago-receive.input.json` (standard JSON, 2 sources — `src/Pago.sol` +
  `src/IRuleProcessor.sol`, UTF-8 no BOM) was exported by
  `forge verify-contract … --show-standard-json-input` from the source tree
  that produced the deployed artifact:
  - artifact creation code is a **byte-prefix of deploy tx `0x80b8b631…5db1`'s
    input** (proven: `cast tx … input` starts with
    `out/Pago.sol/Pago.json`'s `bytecode.object`)
  - artifact `deployedBytecode` **equals the live code** once the immutable
    slots are masked to the artifact's placeholder zeros — both then hash to
    **`0xb73058db6cd6e90bdb2cfa011aace6be86dc3948af9cf2caf3397a9834175ecb`**
    (the only raw difference is baked-in immutable values, first at byte 604
    inside the `circuitId = 1` slot — expected, not a mismatch)
  - the raw live codehash
    **`0x200025ee4c1f4ba92ccce073f2936619d325c710eb298a716b831076e8fef9c5`**
    equals the fork-rehearsal prediction recorded **before** the send
- `Pago-receive.constructor-args.txt` = the **480 bytes (960 hex chars, no
  `0x`) appended after creation code in the deploy tx**, proven equal to
  `cast abi-encode "constructor((address,uint8,uint256)[],address,address,
  uint256,bytes32,address,address,bytes32)"` over RESEARCH §20's values
  (USD₮0 + USDG with cap 1e10, fee `0x7FCe520D…`, processor `0xDd6BB6fb…`,
  circuitId 1, the two recorded codehashes, beacon `0xf70d1ed4…`,
  implementation `0x977f2178…`).

No local `solc` binary exists on this machine, so — disclosed rather than
claimed — the "compiled locally, byte-identical" check of the old submission
was **not** re-run for this build; the three proofs above (deploy-tx prefix,
masked bytecode equality, args re-encoding) are what was actually executed.

## Outcome — VERIFIED 2026-11-29 (OKLink, manual form)

**OKLink displays "Contract source code verified"** for
`0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` (screenshot:
`docs/screenshots/oklink-verified-mainnet-receive.png`). The result page said
*"Contract verification successful — The compilation result of the contract
source code you submitted matches the data on the chain."* Job response:
`{"isSuccess":true,"statusCode":200,"contractCreateTxHash":"0x80b8b631…5db1"}`.
Contract page shows: name Pago, optimization Yes 200 times,
v0.8.28+commit.7893614a, default evmVersion, MIT License, File 1/2 Pago.sol,
File 2/2 IRuleProcessor.sol, created by `0x3f1004aa…2fc4` on tx
`0x80b8b631…5db1`.

### The WAF false-positive (recorded honestly)

Submissions containing the literal source substring `` `eval` `` — from the
comment `/// Gas ceiling for an \`eval\` call.` — were rejected **before any
compilation** with `{"code":3000,"msg":"PARAM_ILLEGAL"}` (3/3 deterministic).
Bisection of all 51,479 chars pinned the trigger to that exact 12-char
fragment:

| decoded `inputJson` content | result |
|---|---|
| `` an `eval` c `` | **PARAM_ILLEGAL** ×3 |
| `an eval c` (no backticks) | ACCEPTED (202) |
| `` an `xyz` c `` (backticks, benign word) | ACCEPTED (202) |

Transport-level escapes (single `\u0065val`, double `\\u0065val`, backtick
`\u0060` encoding) **cannot** work — the filter scans the fully JSON-decoded
source, i.e. the exact text solc would receive.

**Fix applied (Option 1):** removed the two backticks from that one comment in
`Pago-receive.input.json` (`` `eval` `` → `eval`, 1→0 occurrences; file went
53,523 → 53,522 bytes). Submitted → accepted (202) → verified (200).

**Disclosure:** the published source therefore differs from the repo source by
exactly those **2 backtick characters** in one comment. This changes no code —
only the CBOR/ipfs metadata trailer (`…c76e4f90…0033`) hashes source text, and
**OKLink compares bytecode ignoring that trailer** (empirically proven: this
edited submission matched the on-chain code). All executable bytes are
identical; `forge build` output and repo source are untouched.

## Fill in, step by step (as executed)

1. Open the form URL above (network: X Layer, EVM).
2. **Contract address:** `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`
3. **Compiler type:** `Solidity(StandardJsonInput)`
4. **Compiler version:** `v0.8.28+commit.7893614a` — do not pick a nearby
   version (the dropdown stays disabled until steps 2–3 are filled).
5. **Next.** On page 2:
   - **Standard JSON input:** upload/paste the contents of
     **`verify-oklink/Pago-receive.input.json`** as-is (UTF-8; keep the
     non-ASCII characters in comments intact)
   - **Constructor arguments:** paste the contents of
     **`verify-oklink/Pago-receive.constructor-args.txt`** (960 hex chars,
     no `0x`). If the field rejects it, prepend `0x`.
   - If asked separately: **optimizer enabled**, **runs 200**.
6. ~~Success = the contract page switches to verified / shows Read Contract.~~
   **DONE 2026-11-29** — the contract page shows "Contract source code
   verified" (see Outcome above). These steps are kept as the record of how it
   was done.

## Fallback (only if StandardJsonInput is rejected)

- **Compiler type:** `Solidity(SingleFile)`
- **Source:** `verify-oklink/Pago-receive.flat.sol` (forge flatten)
- Same version v0.8.28, optimizer 200.
- Caveat: the flattened file's metadata tail differs from the deployed one
  (different source layout), so the explorer may report a bytecode mismatch —
  prefer Standard JSON.

## Files

| File | Role |
|---|---|
| `Pago-receive.input.json` | primary — standard JSON input, forge-exported from the deployed source tree |
| `Pago-receive.constructor-args.txt` | constructor args from the deploy tx (proven == §20 encoding) |
| `Pago-receive.flat.sol` | single-file fallback |
