/* TAP-02 simulator tests — run with: node frontend/test/tap02.test.mjs
 *
 * The oracle is the official vector set published with the spec
 * (github.com/TapeOutProtocol/TAPs, assets/tap-02/vectors.json), saved at
 * test/fixtures/tap02-vectors.json. Those vectors were constructed by the
 * spec's authors, not sent to a chain (chainVerified is false in the file),
 * so a green run means this simulator agrees with the published semantics —
 * which is exactly the claim the public prover makes when it replays a live
 * netlist: "the browser's evaluator follows TAP-02 as written".
 *
 * Covered: all 5 valid nets (combinational truth tables, the sequential
 * `toggle`, the stateful `ref_with_state`), all 8 ill-formed nets (each must
 * throw the spec's exact reason), the 5 §5 packing edge cases, and Split3's
 * own shape — the circuit the prover will actually run.
 *
 * Nothing here touches the network; every value came from the fixture. */

import { readFileSync } from "node:fs";
import {
  compile,
  runBeat,
  evalCombinational,
  packBits,
  unpackBits,
  getBit,
  hexToBytes,
  bytesToHex,
  Tap02Error,
} from "../tap02.js?v=20261129a";

let passed = 0;
let failed = 0;

function ok(cond, label) {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${label}`);
  }
}

function eq(got, want, label) {
  const g = typeof got === "bigint" ? got.toString() : got;
  const w = typeof want === "bigint" ? want.toString() : want;
  if (g === w) {
    passed++;
  } else {
    failed++;
    console.error(`FAIL: ${label}\n  got  ${g}\n  want ${w}`);
  }
}

function throwsWith(fn, wantReason, label) {
  try {
    fn();
    failed++;
    console.error(`FAIL: ${label} — did not throw`);
  } catch (e) {
    if (e instanceof Tap02Error && e.message === wantReason) {
      passed++;
    } else if (e instanceof Tap02Error) {
      failed++;
      console.error(`FAIL: ${label} — reason ${JSON.stringify(e.message)}\n  want ${JSON.stringify(wantReason)}`);
    } else {
      failed++;
      console.error(`FAIL: ${label} — threw ${e.constructor.name}: ${e.message}`);
    }
  }
}

const V = JSON.parse(readFileSync(new URL("./fixtures/tap02-vectors.json", import.meta.url), "utf8"));
eq(V.format, "tap-netlist-vectors/1", "fixture format");
eq(V.chainVerified, false, "fixture is constructed, not chain-verified");

/* ── §5 packing: bit i lives in byte floor(i/8), bit i%8, LSB first ─────── */

{
  const packed = packBits(0b1011, 4);
  eq(packed.length, 1, "packBits(4 bits) is 1 byte");
  eq(packed[0], 0b1011, "packBits LSB-first");
  eq(unpackBits(packed, 4), 0b1011n, "unpackBits round trip");

  const wide = packBits(0x12345n, 20);
  eq(wide.length, 3, "20 bits -> 3 bytes");
  eq(unpackBits(wide, 20), 0x12345n, "20-bit round trip");

  /* §5: a missing byte reads as 0, extra bits are ignored. */
  eq(getBit(new Uint8Array(0), 0), 0, "empty vector reads 0");
  eq(getBit(new Uint8Array([0xff]), 9), 0, "past the end reads 0");
  eq(getBit(new Uint8Array([0b0000_0010]), 1), 1, "bit 1 of byte 0");
}

/* ── all 5 valid nets: every row of every table, checked ────────────────── */

for (const v of V.valid) {
  const program = compile(v.netlist, v.nIn, v.nOut, v.refs.length ? makeResolver(v) : undefined);
  const tag = v.name;

  /* The vector's own nState must match what the decoder derived. */
  eq(program.nState, v.nState, `${tag}: nState`);

  if (v.truthTable) {
    /* Combinational: every row is (inputs) -> (outputs). */
    ok(program.nState === 0, `${tag}: truthTable implies nState 0`);
    let rows = 0;
    for (const row of v.truthTable) {
      const out = evalCombinational(program, hexToBytes(row.inputs));
      eq(bytesToHex(out), "0x" + row.outputs, `${tag}: inputs ${row.inputs}`);
      rows++;
    }
    ok(rows > 0, `${tag}: has rows`);
  }

  if (v.beats) {
    /* Sequential: (state, inputs) -> (newState, outputs), §4. */
    ok(program.nState > 0, `${tag}: beats imply nState > 0`);
    for (const [i, row] of v.beats.entries()) {
      const { newState, outputs } = runBeat(program, hexToBytes(row.state), hexToBytes(row.inputs));
      eq(bytesToHex(newState), "0x" + row.newState, `${tag}: beat ${i} newState`);
      eq(bytesToHex(outputs), "0x" + row.outputs, `${tag}: beat ${i} outputs`);
    }
  }
}

/* `ref_with_state` needs its REF target resolvable from the vector itself. */
function makeResolver(v) {
  const targets = new Map();
  for (const r of v.refs) {
    targets.set(`${r.cpu}:${r.id}`, compile(r.netlist, r.nIn, r.nOut));
  }
  return (cpu, id) => targets.get(`${cpu}:${id}`) ?? null;
}

/* ── sequential: `toggle` really has memory ─────────────────────────────── */

{
  const v = V.valid.find((x) => x.name === "toggle");
  const program = compile(v.netlist, v.nIn, v.nOut);
  ok(program.latches > 0, "toggle has latches");

  /* Feed the same input twice from a fresh state: a one-beat delay means
     the second beat must see the first beat's state. */
  const inputs = hexToBytes(v.beats[0].inputs);
  const first = runBeat(program, new Uint8Array((program.nState + 7) >> 3), inputs);
  const second = runBeat(program, first.newState, inputs);
  ok(
    bytesToHex(first.outputs) !== bytesToHex(second.outputs) ||
      bytesToHex(first.newState) !== bytesToHex(second.newState),
    "toggle: same input, different state -> different behaviour",
  );
}

/* ── all 8 ill-formed nets: each must throw the spec's exact reason ─────── */

for (const bad of V.illFormed) {
  throwsWith(
    () => compile(bad.netlist, bad.nIn, bad.nOut, bad.refs.length ? makeResolver(bad) : undefined),
    bad.reason,
    `ill-formed ${bad.name}`,
  );
}

/* ── bounds this file adds on top of §3 (§7 requirement 1) ──────────────── */

{
  /* The §3 order: records are read first (condition 1), then the signal cap,
     then the pin range, then "too few signals" — the reference
     implementation's order, so a netlist failing two checks names the same
     one here as there. These use a well-formed netlist so the pin range is
     the check that fires. */
  throwsWith(() => compile("0x03", 1, 1), "unknown opcode 0x03 at byte 0", "unknown opcode refused");
  throwsWith(() => compile("0x00000002000003", -1, 1), "nIn/nOut out of range", "negative nIn refused");
  throwsWith(() => compile("0x00000002000003", 1.5, 1), "nIn/nOut out of range", "fractional nIn refused");
  throwsWith(() => compile("0x00000002000003", 2, 0), "nIn/nOut out of range", "nOut 0 refused");
  throwsWith(() => compile("0x", 0, 1), "too few signals for outputs", "empty netlist with nOut=1 refused");
}

/* ── Split3's own shape, the circuit the prover will run ────────────────── */

{
  const split3 = readFileSync(new URL("./fixtures/split3-netlist.hex", import.meta.url), "utf8").trim();
  const program = compile(split3, 15, 1);
  eq(program.nands, 104, "Split3: 104 NANDs");
  eq(program.latches, 0, "Split3: no latches");
  eq(program.refs, 0, "Split3: no refs");
  eq(program.nState, 0, "Split3: nState is 0");
  eq(program.signals, 2 + 15 + 104, "Split3: 121 signals");

  /* Split3.sol: one output, 1 iff the three 5-bit shares sum to exactly
     TARGET = 20 (i.e. 100% in 5% steps). Two spot checks from RESEARCH
     plus the two counter-examples, then the exhaustive sweep below. */
  const out = (s1, s2, s3) => getBit(evalCombinational(program, packBits(s1 | (s2 << 5) | (s3 << 10), 15)), 0);
  eq(out(20, 0, 0), 1, "Split3: 20/0/0 (default split) is valid");
  eq(out(10, 6, 4), 1, "Split3: 10/6/4 (rule split) is valid");
  eq(out(10, 0, 0), 0, "Split3: 10/0/0 (sums to 50%) is invalid");
  eq(out(19, 1, 1), 0, "Split3: 19/1/1 (sums to 105%) is invalid");

  /* Exhaustive agreement with Split3.sol's plain statement of the rule.
     32,768 vectors, computed here and compared bit for bit. */
  let bad = 0;
  for (let v = 0; v < 1 << 15; v++) {
    const s1 = v & 31;
    const s2 = (v >> 5) & 31;
    const s3 = (v >> 10) & 31;
    const want = s1 + s2 + s3 === 20 ? 1 : 0;
    const got = getBit(evalCombinational(program, packBits(v, 15)), 0);
    if (got !== want) bad++;
  }
  eq(bad, 0, "Split3: all 32,768 vectors match the Solidity rule");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
