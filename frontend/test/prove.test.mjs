/* Prover tests — run with: node frontend/test/prove.test.mjs
 *
 * The transport is faked, but not circularly: the fake chain decides an
 * answer with the *plain Solidity statement* of Split3's rule (sum of the
 * three 5-bit shares equals TARGET), with AmountAtLeast's rule (the ten-bit
 * amount reaches 500 steps), or with a hand-written NAND, never with
 * tap02.js. So a green run says the prover's encoding, batching, index
 * alignment, progress, cancellation and refusal paths work — while "does the
 * browser simulator agree with the chain" stays tap02.test.mjs's job, checked
 * against the official vector set.
 *
 * Nothing here touches the network. */

import { readFileSync } from "node:fs";
import { encodeTuple, decodeTuple, callData } from "../abi.js?v=20261129a";
import {
  PSEL,
  EVALS_PER_AGG,
  AGGS_PER_BATCH,
  MAX_INPUT_BITS,
  encodeEval,
  decodeEvalReturn,
  encodeAggregate3,
  decodeAggregate3,
  encodeCircuitInfo,
  decodeCircuitInfo,
  encodeNetlist,
  decodeNetlist,
  encodeLinkKeyOf,
  decodeLinkKeyOf,
  loadCircuit,
  probeStep,
  runProof,
} from "../prove.js?v=20261129a";
/* The recorded deployment values the fixture must agree with: config's
   testnet netlistHash is the keccak the chain served on 2026-12-01. */
import { XLAYER } from "../config.js?v=20261201a";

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
    console.error(`FAIL: ${label}\n  got  ${JSON.stringify(g)}\n  want ${JSON.stringify(w)}`);
  }
}

const V = JSON.parse(readFileSync(new URL("./fixtures/tap02-vectors.json", import.meta.url), "utf8"));
const SPLIT3 = readFileSync(new URL("./fixtures/split3-netlist.hex", import.meta.url), "utf8").trim();
/* The AmountAtLeast netlist, read back from the testnet stand-in's
   `netlist(2)` on 2026-12-01 — config.js pins its keccak. */
const AMOUNT = readFileSync(new URL("./fixtures/amountatleast-netlist.hex", import.meta.url), "utf8").trim();
const NAND_NETLIST = V.valid.find((v) => v.name === "nand").netlist;
const TOGGLE = V.valid.find((v) => v.name === "toggle");

const AGG_RESULTS = [{ array: { struct: [["success", "bool"], ["returnData", "bytes"]] } }];
const AGG_CALLS = [{ array: { struct: [["target", "address"], ["allowFailure", "bool"], ["callData", "bytes"]] } }];

/* ── the fake chain ──────────────────────────────────────────────────────── */

/**
 * Split3's rule, stated the way Split3.sol states it: no simulator involved.
 *
 * The inputs arrive §5-packed — bit i of the vector is bit (i mod 8) of byte
 * floor(i / 8) — so byte 0 carries shares 1 and part of 2, not the high bits.
 * Reading the hex as one big-endian integer gets this backwards; the bytes
 * have to be reassembled low bit first.
 */
function split3Rule(inputsHex) {
  const h = inputsHex.replace(/^0x/, "").padEnd(4, "0");
  const byte0 = parseInt(h.slice(0, 2), 16) || 0;
  const byte1 = parseInt(h.slice(2, 4), 16) || 0;
  const bits = byte0 | (byte1 << 8);
  const s1 = bits & 31;
  const s2 = (bits >> 5) & 31;
  const s3 = (bits >> 10) & 31;
  return s1 + s2 + s3 === 20 ? "0x01" : "0x00";
}

/** One hand-written NAND gate: the `nand` fixture's whole truth table. */
function nandRule(inputsHex) {
  const h = inputsHex.replace(/^0x/, "").padEnd(2, "0");
  const b = parseInt(h.slice(0, 2), 16);
  const a = b & 1;
  const c = (b >> 1) & 1;
  return a & c ? "0x00" : "0x01";
}

/**
 * AmountAtLeast's rule, stated the plain Solidity way: the ten input bits
 * are the credited amount in steps (byte 0 = bits 0-7, byte 1 = bits 8-9,
 * the same §5 packing split3Rule reads), and the output is 1 exactly when
 * steps >= 500 — AmountAtLeast.THRESHOLD, Pago.AMOUNT_THRESHOLD, and
 * config's amountAtLeast.thresholdSteps, one number in three places.
 *
 * No simulator involved: a green run below says the browser's own NAND
 * evaluation of the real netlist agrees with this statement on every one
 * of the 2^10 vectors.
 */
function amountRule(inputsHex) {
  const h = inputsHex.replace(/^0x/, "").padEnd(4, "0");
  const byte0 = parseInt(h.slice(0, 2), 16) || 0;
  const byte1 = parseInt(h.slice(2, 4), 16) || 0;
  const steps = byte0 | (byte1 << 8);
  return steps >= 500 ? "0x01" : "0x00";
}

/* ── keccak256, by hand ────────────────────────────────────────────────────
   Node's crypto has no keccak — `sha3-256` is NIST SHA-3, a different
   padding, and hashes differently — so tying the fixture bytes to config's
   recorded netlistHash needs the permutation written out. Kept minimal
   (BigInt lanes, keccak-f[1600], the original Keccak 0x01/0x80 padding)
   and never trusted bare: the three `cast keccak` vectors below run first,
   so a wrong implementation fails loudly before it is asked about the
   fixture. Multi-block coverage comes from the 200-byte vector; the fixture
   itself is 112 bytes, a single absorb block. */
const KECCAK_RC = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n,
];
/* ρ rotation offsets, lane index x + 5y (Keccak's table, not SHA-3's — the
   offsets are identical, but the padding differs, so both are spelled out). */
const KECCAK_RHO = [
  0n, 1n, 62n, 28n, 27n, 36n, 44n, 6n, 55n, 20n,
  3n, 10n, 43n, 25n, 39n, 41n, 45n, 15n, 21n, 8n,
  18n, 2n, 61n, 56n, 14n,
];
const K_MASK = (1n << 64n) - 1n;
const rotl64 = (v, n) => (n === 0n ? v : ((v << n) | (v >> (64n - n))) & K_MASK);

function keccakF1600(a) {
  for (let round = 0; round < 24; round++) {
    /* θ */
    const c = [];
    for (let x = 0; x < 5; x++) c[x] = a[x] ^ a[x + 5] ^ a[x + 10] ^ a[x + 15] ^ a[x + 20];
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1n);
      for (let y = 0; y < 5; y++) a[x + 5 * y] ^= d;
    }
    /* ρ and π together: B[y, 2x+3y] = rot(A[x, y]) */
    const b = new Array(25);
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl64(a[x + 5 * y], KECCAK_RHO[x + 5 * y]);
      }
    }
    /* χ */
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        a[x + 5 * y] = b[x + 5 * y] ^ ((~b[((x + 1) % 5) + 5 * y] & K_MASK) & b[((x + 2) % 5) + 5 * y]);
      }
    }
    /* ι */
    a[0] ^= KECCAK_RC[round];
  }
}

function keccak256(bytes) {
  const rate = 136; // keccak-256: 1600 - 2*512 bits
  const pad = new Uint8Array(Math.ceil((bytes.length + 1) / rate) * rate);
  pad.set(bytes);
  pad[bytes.length] ^= 0x01; // original Keccak domain byte (SHA-3 uses 0x06)
  pad[pad.length - 1] ^= 0x80;
  const a = new Array(25).fill(0n);
  for (let off = 0; off < pad.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let b = 7; b >= 0; b--) lane = (lane << 8n) | BigInt(pad[off + i * 8 + b]);
      a[i] ^= lane;
    }
    keccakF1600(a);
  }
  let out = "0x";
  for (let i = 0; i < 4; i++) {
    let lane = a[i];
    for (let b = 0; b < 8; b++) {
      out += (lane & 0xffn).toString(16).padStart(2, "0");
      lane >>= 8n;
    }
  }
  return out;
}

const hexToBytes = (hex) =>
  Uint8Array.from(hex.replace(/^0x/, "").match(/../g) ?? [], (b) => parseInt(b, 16));

/**
 * Build a fake `ethCall` + `ethBatch` over a described circuit.
 *
 * `describe` gives the shape; `answer` picks the rule; `overrides` can make
 * linkKeyOf lie, pin fail, or step revert — each of which the prover must
 * report rather than swallow.
 *
 * `ethBatch` has to decode the Multicall3 envelope the prover sends and
 * answer each inner call, because that is what the real endpoint does: the
 * fake is a chain, not a stub that echoes whatever it is handed.
 */
function fakeChain({ nIn, nOut, nState, gateCount, netlist, hash, pinned = true, stepWorks = false, answer }) {
  const hashFn = hash || "0x" + "11".repeat(32);

  const handle = (to, data) => {
    const sel = data.slice(0, 10);
    if (sel === PSEL.circuitInfo) {
      return "0x" + encodeTuple(["uint32", "uint32", "uint32", "uint32"], [nIn, nOut, nState, gateCount]);
    }
    if (sel === PSEL.netlist) return "0x" + encodeTuple(["bytes"], [netlist]);
    if (sel === "0x2867835e") return "0x" + encodeTuple(["bytes32"], [hashFn]); // linkKeyOf
    if (sel === "0xca24c8f4") return "0x" + encodeTuple(["bool"], [pinned]); // evaluatorPinned
    if (sel === PSEL.step) {
      if (!stepWorks) throw Object.assign(new Error("execution reverted"), { rpc: true });
      return "0x" + encodeTuple(["bytes", "bytes"], ["0x00", "0x01"]);
    }
    if (sel === PSEL.eval) {
      const inputsHex = decodeCallBytes(data);
      return "0x" + encodeTuple(["bytes"], [answer(inputsHex)]);
    }
    throw new Error("fake chain: unexpected selector " + sel);
  };

  const ethCall = async (to, data) => handle(to, data);

  const ethBatch = async (calls) =>
    calls.map(([, params]) => {
      const [{ data }] = params;
      if (data.slice(0, 10) !== PSEL.aggregate3) throw new Error("fake chain: expected aggregate3");
      /* base 4 skips the 4-byte selector: decodeTuple reads byte positions
         from the start of the hex string, selector included. The tuple has
         one member — the array — so the rows are at [0]. */
      const [rows] = decodeTuple(AGG_CALLS, data, 4);
      const inner = rows.map((row) => {
        try {
          return { success: true, returnData: handle(row.target, row.callData) };
        } catch {
          /* allowFailure: true is what the prover sends — a revert comes back
             as a row, never as a failed batch. */
          return { success: false, returnData: "0x08c379a0" };
        }
      });
      return "0x" + encodeTuple(AGG_RESULTS, [inner]);
    });

  return { ethCall, ethBatch };
}

/**
 * Pull the `bytes` argument out of an `eval(uint256,bytes)` call.
 *
 * Layout after the 4-byte selector: word0 = circuitId, word1 = offset to the
 * payload (relative to the start of the arguments), word2 = length, then the
 * payload itself. Char positions must include the leading `0x`, which is what
 * the first version of this helper got wrong — it read one word early and
 * handed the rule a wrong input.
 */
function decodeCallBytes(data) {
  const byteAt = (n) => 2 + n * 2; // hex chars for byte n, `0x` included
  const off = Number(BigInt("0x" + data.slice(byteAt(4 + 32), byteAt(4 + 64))));
  const at = 4 + off;
  const len = Number(BigInt("0x" + data.slice(byteAt(at), byteAt(at + 32))));
  return "0x" + data.slice(byteAt(at + 32), byteAt(at + 32 + len));
}

/* ── encoding round trips ────────────────────────────────────────────────── */

{
  /* `decode*` functions take *return* data, so the fake reply is a bare
     tuple — the selector prefix on `encode*` output is what `eth_call` sends,
     not what comes back. */
  const info = decodeCircuitInfo("0x" + encodeTuple(["uint32", "uint32", "uint32", "uint32"], [7, 8, 9, 10]));
  eq(Object.keys(info).join(","), "nIn,nOut,nState,gateCount", "circuitInfo shape");
  eq(`${info.nIn}/${info.nOut}/${info.nState}/${info.gateCount}`, "7/8/9/10", "circuitInfo values");

  eq(decodeNetlist("0x" + encodeTuple(["bytes"], ["0x00000002000003"])), "0x00000002000003", "netlist round trip");
  eq(decodeEvalReturn("0x" + encodeTuple(["bytes"], ["0x01"])), "0x01", "eval return decode");

  const key = "0x" + "ab".repeat(32);
  eq(decodeLinkKeyOf("0x" + encodeTuple(["bytes32"], [key])), key, "linkKeyOf decode");
  ok(/^0x2867835e/.test(encodeLinkKeyOf("0xdeadbeef")), "linkKeyOf selector");

  /* aggregate3 must survive the full ABI round trip, nested array of structs
     with a dynamic member — the shape abi.js has to get exactly right. */
  const rows = [
    { target: "0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4", allowFailure: true, callData: "0x934d06ea00" },
    { target: "0xcA11bde05977b3631167028862bE2a173976CA11", allowFailure: false, callData: "0x" },
  ];
  const encoded = encodeAggregate3(rows);
  ok(/^0x82ad56cb/.test(encoded), "aggregate3 selector");

  const reply =
    "0x" +
    encodeTuple(AGG_RESULTS, [
      [
        { success: true, returnData: "0x01" },
        { success: false, returnData: "0x08c379a0" },
      ],
    ]);
  const decoded = decodeAggregate3(reply);
  eq(decoded.length, 2, "aggregate3 row count");
  eq(decoded[0].success, true, "row 0 success");
  eq(decoded[0].returnData, "0x01", "row 0 data");
  eq(decoded[1].success, false, "row 1 reverted");
}

/* ── loadCircuit ─────────────────────────────────────────────────────────── */

{
  const fake = fakeChain({
    nIn: 15, nOut: 1, nState: 0, gateCount: 104,
    netlist: SPLIT3, hash: "0x" + "aa".repeat(32),
  });
  const c = await loadCircuit({
    ethCall: fake.ethCall, processor: "0x" + "22".repeat(20), circuitId: 1,
    pago: "0x" + "33".repeat(20), linkNetlistHash: "0x" + "aa".repeat(32),
  });
  eq(c.nIn, 15, "loadCircuit nIn");
  eq(c.gateCount, 104, "loadCircuit gateCount");
  eq(c.netlist, SPLIT3, "loadCircuit netlist");
  eq(c.pinned, true, "loadCircuit pinned");
  eq(c.hashMatches, true, "loadCircuit hash matches the link");

  const c2 = await loadCircuit({
    ethCall: fake.ethCall, processor: "0x" + "22".repeat(20), circuitId: 1,
    pago: "0x" + "33".repeat(20), linkNetlistHash: "0x" + "bb".repeat(32),
  });
  eq(c2.hashMatches, false, "a differing link hash is reported, not thrown");
}

/* ── the happy path: Split3, all 4 NAND vectors via the independent rule ── */

{
  const fake = fakeChain({
    nIn: 2, nOut: 1, nState: 0, gateCount: 1,
    netlist: NAND_NETLIST, answer: nandRule,
  });
  const seen = [];
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
    onProgress: (p) => seen.push(p),
  });
  eq(res.status, "ok", "nand proof status");
  eq(res.kind, "combinational", "nand proof kind");
  eq(res.total, 4, "nand proof total");
  eq(res.matched, 4, "nand proof matched");
  eq(res.mismatchCount, 0, "nand proof mismatches");
  eq(res.crossChecked, true, "browser counts agree with the chain's");
  ok(seen.some((p) => p.phase === "proving" && p.done === 4), "progress reached the end");
  ok(seen.length >= 2, "progress reported more than once");
}

/* ── a disagreement is reported, not hidden ──────────────────────────────── */

{
  const fake = fakeChain({
    nIn: 2, nOut: 1, nState: 0, gateCount: 1,
    netlist: NAND_NETLIST,
    answer: (h) => (h === "0x03" ? "0x01" : nandRule(h)), // lie about one vector
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  eq(res.status, "ok", "mismatch still completes");
  eq(res.matched, 3, "three vectors agree");
  eq(res.mismatchCount, 1, "one vector disagrees");
  eq(res.mismatches.length, 1, "one mismatch recorded");
  eq(res.mismatches[0].inputs, "0x03", "the offending vector is named");
  eq(res.mismatches[0].local, "0x00", "browser said 0");
  eq(res.mismatches[0].chain, "0x01", "chain said 1");
  eq(res.reason, "1 of 4 vectors disagreed", "summary line");
}

/* ── a reverting chain call is a mismatch, not a crash ───────────────────── */

{
  const fake = fakeChain({
    nIn: 2, nOut: 1, nState: 0, gateCount: 1,
    netlist: NAND_NETLIST,
    answer: (h) => {
      if (h === "0x01") throw Object.assign(new Error("revert"), { rpc: true });
      return nandRule(h);
    },
  });
  /* The fake throws inside ethBatch; runProof must treat a transport failure
     as an error rather than pretending the vector matched. */
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  ok(res.status === "error" || res.mismatchCount > 0, `a revert is surfaced (got ${res.status})`);
}

/* ── Split3 itself, 4 vectors through the plain rule ─────────────────────── */

{
  const fake = fakeChain({
    nIn: 15, nOut: 1, nState: 0, gateCount: 104,
    netlist: SPLIT3, answer: split3Rule,
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
    linkNetlistHash: "0x" + "11".repeat(32),
  });
  eq(res.status, "ok", "split3 proof status");
  eq(res.total, 1 << 15, "split3 enumerates 2^15");
  eq(res.matched, 1 << 15, "split3 all match the plain rule");
  eq(res.mismatchCount, 0, "split3 no mismatches");
  eq(res.netlistBytes, 728, "split3 netlist size");
}

/* ── keccak256: three `cast keccak` vectors, before anything trusts it ───── */

{
  eq(keccak256(new Uint8Array(0)), "0xc5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470", "keccak256(\"\") matches cast");
  eq(keccak256(new TextEncoder().encode("abc")), "0x4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45", "keccak256(\"abc\") matches cast");
  /* 200 bytes of 0x61 — two absorb blocks, so the loop, not just one
     permutation, is covered before the fixture hash is believed. */
  eq(keccak256(new Uint8Array(200).fill(0x61)), "0x96ea54061def936c4be90b518992fdc6f12f535068a256229aca54267b4d084d", "keccak256 of a two-block message matches cast");
}

/* ── the AmountAtLeast fixture: bytes from chain, hash from config ────────── */

{
  /* Shape first: `0x` + 224 hex chars = 112 bytes, the netlist(2) the
     testnet stand-in served on 2026-12-01 (recorded in config). */
  eq(AMOUNT.slice(0, 2), "0x", "fixture is 0x-prefixed");
  eq((AMOUNT.length - 2) / 2, 112, "fixture is 112 bytes");
  ok(/^[0-9a-f]+$/.test(AMOUNT.slice(2)), "fixture hex is lowercase and even");

  /* The whole point of carrying keccak above: these exact bytes hash to
     the netlistHash config pins for testnet, which was read back from the
     chain — so a stale or edited fixture fails here, loudly. */
  const fixtureHash = keccak256(hexToBytes(AMOUNT));
  eq(fixtureHash, XLAYER.pago.testnet.netlistHash, "fixture keccak == config's testnet netlistHash");

  /* config's amount-at-least metadata is the circuit's own constants
     (AmountAtLeast.sol: N_IN 10, NAND_COUNT 16, STEP 1e6, THRESHOLD 500,
     MAX_STEPS 1023) — one number changed anywhere breaks this row. */
  const amt = XLAYER.amountAtLeast;
  eq(amt.circuitId, 2, "config: AmountAtLeast is circuit id 2");
  eq(amt.inputs, 10, "config: ten inputs");
  eq(amt.nands, 16, "config: sixteen NANDs");
  eq(amt.step, 1_000_000, "config: one step == 1e6 base units");
  eq(amt.thresholdSteps, 500, "config: threshold 500 steps");
  eq(amt.maxSteps, 1023, "config: ten-bit field tops out at 1023");
  eq(XLAYER.pago.testnet.circuitId, 2, "config: testnet Pago judges circuit 2");
}

/* ── loadCircuit over the real fixture ───────────────────────────────────── */

{
  const fake = fakeChain({
    nIn: 10, nOut: 1, nState: 0, gateCount: 16,
    netlist: AMOUNT, hash: XLAYER.pago.testnet.netlistHash,
  });
  const c = await loadCircuit({
    ethCall: fake.ethCall, processor: "0x" + "22".repeat(20), circuitId: 2,
    pago: "0x" + "33".repeat(20), linkNetlistHash: XLAYER.pago.testnet.netlistHash,
  });
  eq(c.nIn, 10, "amount loadCircuit nIn");
  eq(c.nOut, 1, "amount loadCircuit nOut");
  eq(c.nState, 0, "amount loadCircuit combinational");
  eq(c.gateCount, 16, "amount loadCircuit gateCount");
  eq(c.netlist, AMOUNT, "amount loadCircuit netlist");
  eq(c.pinned, true, "amount loadCircuit pinned");
  eq(c.hashMatches, true, "amount loadCircuit hash matches config");

  /* A link that pinned some other netlist must be reported, not absorbed. */
  const c2 = await loadCircuit({
    ethCall: fake.ethCall, processor: "0x" + "22".repeat(20), circuitId: 2,
    pago: "0x" + "33".repeat(20), linkNetlistHash: XLAYER.pago.testnet.netlistHash.slice(0, -1) + "0",
  });
  eq(c2.hashMatches, false, "a differing link hash is reported");
}

/* ── AmountAtLeast itself: all 2^10 vectors through the plain rule ───────── */

{
  const fake = fakeChain({
    nIn: 10, nOut: 1, nState: 0, gateCount: 16,
    netlist: AMOUNT, hash: XLAYER.pago.testnet.netlistHash, answer: amountRule,
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 2,
    pago: "0x" + "33".repeat(20),
    linkNetlistHash: XLAYER.pago.testnet.netlistHash,
  });
  eq(res.status, "ok", "amount proof status");
  eq(res.kind, "combinational", "amount proof kind");
  eq(res.total, 1 << 10, "amount proof enumerates 2^10");
  eq(res.matched, 1 << 10, "amount all 1024 vectors match the plain rule");
  eq(res.mismatchCount, 0, "amount no mismatches");
  eq(res.crossChecked, true, "browser gate count agrees with the chain's");
  eq(res.netlistBytes, 112, "amount netlist size");
  eq(res.hashMatches, true, "amount proof carried the config hash");
}

/* ── the threshold boundary: 499 fails, 500 passes ────────────────────────── */

{
  /* The rule in isolation, at the exact step where it must flip, plus the
     two edges of the ten-bit field. Inputs arrive §5-packed the same way
     split3Rule reads them: byte 0 = bits 0-7, byte 1 = bits 8-9. */
  eq(amountRule("0x0000"), "0x00", "0 steps -> 0");
  eq(amountRule("0xf301"), "0x00", "499 steps (0x1f3) -> 0, one below the line");
  eq(amountRule("0xf401"), "0x01", "500 steps (0x1f4) -> 1, exactly at the line");
  eq(amountRule("0xff03"), "0x01", "1023 steps (0x3ff) -> 1, the ten-bit max");

  /* The same boundary through the full prover: the chain lies only at the
     500 vector, and exactly that one disagreement must surface — proof the
     enumeration really visits the threshold and reports it by input. */
  const fake = fakeChain({
    nIn: 10, nOut: 1, nState: 0, gateCount: 16,
    netlist: AMOUNT,
    answer: (h) => (h === "0xf401" ? "0x00" : amountRule(h)), // deny the pass
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 2,
  });
  eq(res.status, "ok", "boundary lie still completes");
  eq(res.matched, 1023, "1023 vectors agree");
  eq(res.mismatchCount, 1, "exactly the threshold vector disagrees");
  eq(res.mismatches[0].inputs, "0xf401", "the offending vector is the 500-step one");
  eq(res.mismatches[0].local, "0x01", "browser said 1 (at threshold)");
  eq(res.mismatches[0].chain, "0x00", "chain said 0");
}

/* ── batching geometry ───────────────────────────────────────────────────── */

{
  eq(EVALS_PER_AGG, 100, "100 evals per aggregate3 (50M gas cap, measured)");
  eq(AGGS_PER_BATCH, 10, "10 aggregate3 per JSON-RPC batch (endpoint -32014 cap)");
  eq(MAX_INPUT_BITS, 20, "enumeration cap");
}

/* ── refusals ────────────────────────────────────────────────────────────── */

{
  /* A stateful circuit whose `step` does not answer: the exact handoff words. */
  const fake = fakeChain({
    nIn: TOGGLE.nIn, nOut: TOGGLE.nOut, nState: TOGGLE.nState, gateCount: TOGGLE.nState + 1,
    netlist: TOGGLE.netlist, stepWorks: false, answer: () => "0x00",
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  eq(res.status, "refused", "step-probe failure refuses");
  eq(res.kind, "sequential", "labelled sequential");
  eq(
    res.refusedReason,
    "sequential circuit — step() ABI not confirmed; refusing to guess",
    "exact refusal wording",
  );
}

{
  /* `step` answers: still refused, but for size, and saying so. */
  const fake = fakeChain({
    nIn: TOGGLE.nIn, nOut: TOGGLE.nOut, nState: TOGGLE.nState, gateCount: TOGGLE.nState + 1,
    netlist: TOGGLE.netlist, stepWorks: true, answer: () => "0x00",
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  eq(res.status, "refused", "confirmed step still refuses on size");
  ok(/step\(\) answered/.test(res.probeReason || ""), "probe success is reported");
  ok(res.transitions && BigInt(res.transitions) > 0n, "transition count is given");
}

{
  /* More inputs than the page will enumerate. */
  const fake = fakeChain({
    nIn: 21, nOut: 1, nState: 0, gateCount: 1,
    netlist: "0x00000002000003", answer: () => "0x00",
  });
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  eq(res.status, "refused", "21 inputs refused");
  ok(/2\^21|21 inputs/.test(res.refusedReason || ""), "refusal names the size");
}

{
  /* An endpoint that will not answer at all. */
  const dead = {
    ethCall: async () => {
      throw new Error("no RPC endpoint answered");
    },
    ethBatch: async () => {
      throw new Error("no RPC endpoint answered");
    },
  };
  const res = await runProof({
    ethCall: dead.ethCall, ethBatch: dead.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
  });
  eq(res.status, "error", "a dead endpoint is an error");
  ok(/no RPC endpoint answered/.test(res.reason || ""), "the transport error is surfaced");
}

/* ── cancellation reports what it had, never a full 100% ─────────────────── */

{
  const fake = fakeChain({
    nIn: 15, nOut: 1, nState: 0, gateCount: 104,
    netlist: SPLIT3, answer: split3Rule,
  });
  let calls = 0;
  const res = await runProof({
    ethCall: fake.ethCall, ethBatch: fake.ethBatch,
    processor: "0x" + "22".repeat(20), circuitId: 1,
    shouldStop: () => ++calls > 1,
  });
  eq(res.status, "cancelled", "stopped proof says cancelled");
  ok(res.matched < res.total, "a cancelled proof is not reported as complete");
}

/* ── probeStep ───────────────────────────────────────────────────────────── */

{
  const ok1 = await probeStep({
    ethCall: async () => "0x" + encodeTuple(["bytes", "bytes"], ["0x01", "0x00"]),
    processor: "0x" + "22".repeat(20), circuitId: 1, nState: 8,
  });
  eq(ok1.confirmed, true, "well-formed step reply confirms");

  const bad = await probeStep({
    ethCall: async () => "0x1234", // not a (bytes,bytes) reply
    processor: "0x" + "22".repeat(20), circuitId: 1, nState: 8,
  });
  eq(bad.confirmed, false, "malformed step reply does not confirm");

  const reverting = await probeStep({
    ethCall: async () => {
      throw new Error("execution reverted");
    },
    processor: "0x" + "22".repeat(20), circuitId: 1, nState: 8,
  });
  eq(reverting.confirmed, false, "reverting step does not confirm");
  ok(/execution reverted/.test(reverting.reason), "the reason is kept");
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;
