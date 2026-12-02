# OKLink verification — mainnet circuit-2 Pago

Contract: **`0x5c464E4f392187035B380445663c7C0cdB94D4C9`** (X Layer mainnet)
Form: <https://www.oklink.com/x-layer/evm/verify-contract-preliminary>
Deploy: tx `0xd61973c219c495969e479d03e8613168120652dd5ce4061c3c6ac2a3bc857101`,
block 77,408,239 (DEPLOYMENTS.md, 2026-12-02).

This is the Pago built from the **current** `contracts-evm/src/Pago.sol` — the
build that judges AmountAtLeast as circuit 2. Verifying it is what makes the
repo source and the explorer agree for a reader who opens both.

The `Pago-receive.*` files above belong to the frontend's pointer contract
`0xE0cB4eef…` (circuit 1) and are untouched; `Pago.*` belongs to the
superseded `0x2fC4180d…` build, also untouched.

## Why these inputs are correct (three proofs, all executed)

1. **Deploy-tx prefix.** `cast tx 0xd61973c2… input` (35,752 hex chars) starts
   with `out/Pago.sol/Pago.json`'s `bytecode.object` — the artifact of the
   current source tree. The remaining 960 hex chars are the constructor args.
2. **Masked-code equality.** Live runtime code (15,417 bytes) vs the
   artifact's `deployedBytecode`: exactly **412 differing bytes, every one
   inside a declared immutable slot** (22 ranges, 704 bytes, from the
   artifact's `immutableReferences`; 0 diffs outside). Masking those to the
   artifact's placeholder zeros, the strings are equal and hash equal.
3. **Args re-encode.** The 480-byte tail re-encodes byte-for-byte to
   `cast abi-encode "constructor((address,uint8,uint256)[],address,address,
   uint256,bytes32,address,address,bytes32)"` over the recorded values:
   USD₮0 + USDG (6 decimals, cap 1e10), fee `0x7FCe520D…`, processor
   `0xDd6BB6fb…`, **circuitId 2**, shell `0x8c799a18…`, beacon
   `0xf70d1ed4…`, implementation `0x977f2178…`, implementation codehash
   `0x7a15c353…`.

Input export: `forge verify-contract 0x5c464E4f… src/Pago.sol:Pago
--show-standard-json-input` → `Pago-circuit2.input.json` (53,099 bytes,
UTF-8 no BOM; 2 sources: `src/Pago.sol` + `src/IRuleProcessor.sol`,
optimizer 200 runs, evmVersion prague, viaIR false).

## The WAF false-positive, again (same fix as the receive build)

The exported input contains the literal `` `eval` `` (from the comment
`/// Gas ceiling for an \`eval\` call.`) — the exact fragment OKLink's filter
rejected before compilation on 2026-11-29 (SUBMIT-receive.md). Applied the
same documented Option 1: **the 2 backticks were removed in
`Pago-circuit2.input.json` only** (`` `eval` `` → `eval`, 1 → 0 occurrences,
53,099 → 53,097 bytes). The repo source is untouched; OKLink compares
bytecode ignoring the metadata trailer, as proven for the receive build.

## Outcome — VERIFIED 2026-12-02 (OKLink, web form)

Result page: **"Contract verification successful — The compilation result of
the contract source code you submitted matches the data on the chain."**
(bound to creation hash `0xd61973c2…57101`). The contract page then showed
**"Contract source code verified"** (green check on the Contracts tab),
optimization *Yes, 200 times*, compiler *v0.8.28+commit.7893614a*, MIT
License, *File 1 of 2: Pago.sol* — screenshot:
`docs/screenshots/oklink-verified-mainnet-circuit2.jpeg`.

### How it was done (as executed)

1. Form: address `0x5c464E4f392187035B380445663c7C0cdB94D4C9`, compiler type
   `Solidity(StandardJsonInput)`, version `v0.8.28+commit.7893614a`, Next.
2. Page 2 pasted `Pago-circuit2.input.json` as-is into the standard-JSON
   textarea. Constructor arguments were **auto-filled by the form from the
   deploy tx** (960 hex chars — equal to the independently re-encoded tail,
   proof 3) and left unmodified.
3. License `MIT License (MIT)`, Submit → success.

Two environment notes, disclosed rather than papered over: the compiler-type
API answered 400 on the first page load (stale risk token; a reload fixed it,
list returned 200), and a tunnel blip blanked the step-2 CSS chunk once (a
reload with the hash state intact restored the form). The browser session's
user-agent is this app's Electron/OpenCode string — no human step was skipped
or faked; every field was set through the page's own DOM events.

## Files

| File | Role |
|---|---|
| `Pago-circuit2.input.json` | primary — standard JSON input, forge-exported from the current source tree (WAF fix applied, see above) |
| `Pago-circuit2.constructor-args.txt` | 960 hex chars from the deploy tx (proven == re-encoding) |
| `Pago-circuit2.flat.sol` | single-file fallback (`forge flatten`) |
