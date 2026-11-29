/* TAP-02 — decode, validate and simulate a circuit netlist.

   This is the browser's half of the reference evaluator. The Solidity twin
   is contracts-evm/src/Tap02.sol, which implements NAND only and refuses
   LATCH and REF rather than guess them; this file implements the whole
   format, because a prover that cannot run a stateful circuit cannot claim
   to prove every transition of one.

   Nothing here is invented. The rules are TAP-02 as published
   (github.com/TapeOutProtocol/TAPs, TAP-02.md, Draft, updated 2026-10-04),
   and the rejection reasons are the ones that TAP's own reference
   implementation (assets/tap-02/reference.py, MIT) raises, so a refusal here
   reads the same as a refusal there. Where this tool refuses for its own
   §7 resource bounds instead, the message says so explicitly:

     §2  records: 0x00 NAND(a:u24,b:u24) 7 bytes -> 1 signal
                  0x01 LATCH(d:u24)       4 bytes -> 1 signal
                  0x02 REF(cpu:20,id:u64,nIns:u8,nOuts:u8,ins:u24 x nIns)
                                             31+3*nIns bytes -> nOuts signals
         no header, no padding, no terminator; multi-byte ints big-endian;
         signal 0 = 0, 1 = 1, 2+i = input i, elements append after that.
     §3  well-formedness, checked in `compile` before any evaluation
         (§7 requirement 1: bound the netlist before running untrusted
         bytes). Conditions 6 and 7 name REF targets, so `compile` takes a
         resolver and validates the whole REF closure eagerly — the same
         shape as the reference implementation's
         `load(data, n_in, n_out, resolve)`.
     §4  one beat: LATCH outputs its state bit from the *previous* beat,
         and only after every element has run does each LATCH's bit in
         newState become s[d]. A LATCH is therefore a one-beat delay.
     §5  bit packing: bit i is bit (i mod 8) of byte floor(i / 8), LSB
         first. Inputs and state are read *leniently* — a missing byte
         reads as 0, extra bits are ignored — and outputs and new state
         are exactly ceil(n/8) bytes with the spare high bits zero. The
         contracts never reject a vector for its length, so neither does
         this file.

   The state layout of §4 is what makes `ref_with_state` in the official
   vector set pass: walking elements in record order, each LATCH takes the
   next single state bit and each REF takes the next block of nState(sub)
   bits, so state order is record order, not signal order.

   Official vectors: test/fixtures/tap02-vectors.json (format
   tap-netlist-vectors/1, from the TAP repository; chainVerified is false
   there because those vectors were constructed, not sent to the chain).

   Nothing in this file touches the network. */

export class Tap02Error extends Error {
  /** `at` is a byte offset into the netlist: where a read stopped, or the
      record a well-formedness check rejected. It is metadata for callers;
      `message` already carries whatever the reason string says. */
  constructor(reason, at) {
    super(reason);
    this.reason = reason;
    this.at = at;
  }
}

/* §7 requirement 1: an evaluator MUST bound cost before evaluating, and a
   short netlist is no guarantee of a cheap one — a REF is 31 bytes and can
   expand to anything. These are refuse-don't-guess limits, not format
   limits: exceeding one means "I will not run this", never "here is an
   answer". They sit deliberately far below §3's format bounds (2^24
   signals, 2^32-1 gates), so in practice this tool refuses first, and says
   "evaluation bound" rather than pretending the netlist is malformed.
   Split3 is 104 gates and one level deep. */
export const MAX_GATES = 1_000_000;
export const MAX_REF_DEPTH = 8;
/* §3 condition 8: S <= 2^24. The spec's own bound on total signals. */
export const MAX_SIGNALS = 1 << 24;
/* §3 condition 2: nIn and nOut each at most 65,536. */
export const MAX_PINS = 65536;
/* §3 condition 7: the spec's own bound on total gates through REF. */
export const SPEC_MAX_GATES = 4294967295; // 2^32 - 1

const OP_NAND = 0x00;
const OP_LATCH = 0x01;
const OP_REF = 0x02;

/* ── bytes ──────────────────────────────────────────────────────────────── */

const HEX = /^[0-9a-fA-F]*$/;

export function hexToBytes(hex) {
  const h = String(hex).replace(/^0x/, "");
  if (h.length % 2) throw new Tap02Error("odd-length hex string");
  if (!HEX.test(h)) throw new Tap02Error("not hex");
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function bytesToHex(bytes) {
  let s = "0x";
  for (const b of bytes) s += b.toString(16).padStart(2, "0");
  return s;
}

/** §5: a missing byte reads as 0, so a short or long vector is never an error. */
export function getBit(bytes, i) {
  const b = bytes[i >> 3];
  return b === undefined ? 0 : (b >> (i & 7)) & 1;
}

export function setBit(bytes, i, v) {
  if (v) bytes[i >> 3] |= 1 << (i & 7);
}

/** Pack the low `nBits` of `value` LSB-first into ceil(nBits/8) zeroed bytes. */
export function packBits(value, nBits) {
  const out = new Uint8Array((nBits + 7) >> 3);
  let v = BigInt(value);
  for (let i = 0; i < nBits; i++) {
    if (v & 1n) out[i >> 3] |= 1 << (i & 7);
    v >>= 1n;
  }
  return out;
}

/** Read ceil(nBits/8) bytes back as a BigInt, low bit first. */
export function unpackBits(bytes, nBits) {
  let v = 0n;
  for (let i = nBits - 1; i >= 0; i--) v = (v << 1n) | BigInt(getBit(bytes, i));
  return v;
}

function u24(b, off) {
  return (b[off] << 16) | (b[off + 1] << 8) | b[off + 2];
}

/** §5 slice: `len` bits starting at bit `offset`, repacked LSB-first. */
function sliceBits(bytes, offset, len) {
  const out = new Uint8Array((len + 7) >> 3);
  for (let i = 0; i < len; i++) if (getBit(bytes, offset + i)) out[i >> 3] |= 1 << (i & 7);
  return out;
}

/** Write the low `len` bits of `src` into `dst` starting at bit `offset`. */
function pasteBits(dst, offset, src, len) {
  for (let i = 0; i < len; i++) {
    if (getBit(src, i)) setBit(dst, offset + i, 1);
  }
}

/* ── decode and validate (§3) ───────────────────────────────────────────── */

/**
 * Decode and validate a netlist against §3, returning the counts a reader
 * wants to see. Throws Tap02Error with the reference implementation's own
 * reason string on anything §3 rejects.
 *
 * `resolveRef(cpu, id)` answers §3 conditions 6 and 7 for REF records: it
 * must return `{ netlist, nIn, nOut }` for an existing circuit of a
 * registered processor, or null when there is none. It is called once per
 * REF record while the netlist is decoded, so the whole REF closure is
 * validated before any beat runs — a program that gets out of here has
 * already passed every check that can be made without evaluating it.
 *
 * A record budget is threaded through the closure so a netlist of REFs
 * cannot expand without bound while it is being validated (§7 req 1);
 * `depth` bounds REF nesting the same way. Both are internal.
 */
export function compile(netlist, nIn, nOut, resolveRef) {
  return compileInto(netlist, nIn, nOut, resolveRef, 0, { records: 0 });
}

function compileInto(netlist, nIn, nOut, resolveRef, depth, budget) {
  const bytes = netlist instanceof Uint8Array ? netlist : hexToBytes(netlist);
  const records = [];
  let nands = 0;
  let latches = 0;
  let refs = 0;
  let produced = 0; // signals the elements will append

  /* §3 condition 1, and §7 requirement 2: every record length is checked
     before it is read, the cursor only ever moves forward, and the running
     record count is bounded as we go so decoding a hostile netlist cannot
     allocate without limit. */
  let i = 0;
  while (i < bytes.length) {
    if (++budget.records > MAX_GATES) {
      throw new Tap02Error("gate count above the evaluation bound", i);
    }
    const at = i; // where this record starts
    const op = bytes[i++];
    if (op === OP_NAND) {
      /* take(3) for a, then take(3) for b — each fails at the offset the
         reference implementation reports, not at the record start. */
      if (i + 3 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      const a = u24(bytes, i);
      i += 3;
      if (i + 3 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      const b = u24(bytes, i);
      i += 3;
      records.push({ op, a, b, at });
      nands++;
      produced++;
    } else if (op === OP_LATCH) {
      if (i + 3 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      records.push({ op, d: u24(bytes, i), at });
      i += 3;
      latches++;
      produced++;
    } else if (op === OP_REF) {
      if (i + 20 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      let cpu = "0x";
      for (let k = 0; k < 20; k++) cpu += bytes[i + k].toString(16).padStart(2, "0");
      i += 20;
      if (i + 8 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      let id = 0n;
      for (let k = 0; k < 8; k++) id = (id << 8n) | BigInt(bytes[i + k]);
      i += 8;
      if (i + 1 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      const nIns = bytes[i++];
      if (i + 1 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
      const nOuts = bytes[i++];
      const ins = [];
      for (let k = 0; k < nIns; k++) {
        if (i + 3 > bytes.length) throw new Tap02Error(`truncated record at byte ${i}`, i);
        ins.push(u24(bytes, i));
        i += 3;
      }
      records.push({ op, cpu, id, nIns, nOuts, ins, at });
      refs++;
      produced += nOuts;
    } else {
      throw new Tap02Error(`unknown opcode 0x${op.toString(16).padStart(2, "0")} at byte ${at}`, at);
    }
  }

  const signals = 2 + nIn + produced;

  /* §3 condition 8, then 2, then 3 — the reference implementation's order,
     so a netlist that fails two checks reports the same one it does. */
  if (signals > MAX_SIGNALS) throw new Tap02Error("more than 2^24 signals");
  if (!Number.isInteger(nIn) || nIn < 0 || nIn > MAX_PINS ||
      !Number.isInteger(nOut) || nOut < 1 || nOut > MAX_PINS) {
    throw new Tap02Error("nIn/nOut out of range");
  }
  /* Outputs must be produced by elements, never inputs or the constants —
     an empty netlist with nOut > 0 would otherwise read constant 1. */
  if (2 + nIn + nOut > signals) throw new Tap02Error("too few signals for outputs");

  /* §3 conditions 4-7, walked once so `first` is the index of the first
     signal the current element produces. NAND and REF may only look
     backwards; LATCH may look forwards, which is how feedback is built.
     The forward-reference wording (a *signal* index, no byte offset) is
     the reference implementation's, not a byte position. */
  const subs = new Map(); // `${cpu}:${id}` -> compiled target
  let nState = 0;
  let gates = 0; // NAND + LATCH, counting each REF'd circuit per reference
  let first = 2 + nIn;
  for (const r of records) {
    if (r.op === OP_NAND) {
      if (r.a >= first) throw new Tap02Error(`signal ${r.a} referenced by element at ${first} is not available`, r.at);
      if (r.b >= first) throw new Tap02Error(`signal ${r.b} referenced by element at ${first} is not available`, r.at);
      gates++;
    } else if (r.op === OP_REF) {
      for (const s of r.ins) {
        if (s >= first) throw new Tap02Error(`signal ${s} referenced by element at ${first} is not available`, r.at);
      }
      if (depth >= MAX_REF_DEPTH) throw new Tap02Error("REF nesting above the evaluation bound", r.at);
      if (typeof resolveRef !== "function") {
        throw new Tap02Error("REF without a resolver", r.at);
      }
      const target = resolveRef(r.cpu, r.id);
      if (!target) throw new Tap02Error("REF target is not a circuit of a registered processor", r.at);
      const sub = compileInto(target.netlist, target.nIn, target.nOut, resolveRef, depth + 1, budget);
      if (sub.nIn !== r.nIns || sub.nOut !== r.nOuts) {
        throw new Tap02Error("REF arity does not match the target circuit", r.at);
      }
      if (sub.nState > MAX_SIGNALS) throw new Tap02Error("REF size", r.at);
      subs.set(`${r.cpu}:${r.id}`, sub);
      nState += sub.nState;
      gates += sub.gates;
    } else {
      /* LATCH: `d` is any index below S — it may point forwards. */
      if (r.d >= signals) throw new Tap02Error(`signal ${r.d} referenced by element at ${first} is not available`, r.at);
      nState += 1;
      gates++;
    }
    first += r.op === OP_REF ? r.nOuts : 1;
  }

  /* §3 condition 7. The record budget above normally fires long before
     either half can, so these are defence in depth for a raised bound. */
  if (nState > MAX_SIGNALS || gates > SPEC_MAX_GATES) throw new Tap02Error("size overflow");

  return { netlist: bytes, nIn, nOut, records, nands, latches, refs, signals, nState, gates, subs };
}

/* ── evaluate (§4, §5) ──────────────────────────────────────────────────── */

/**
 * Run one beat: (state, inputs) -> (newState, outputs).
 *
 * `program` is what `compile` returned. `state` and `inputs` are packed per
 * §5 and read leniently, exactly as the contracts read them — a short
 * vector reads as zeros rather than erroring, because that is what the
 * chain does and a prover that disagreed with it here would be worthless.
 * Every REF was resolved at compile time, so nothing here can fail for
 * lack of a target.
 *
 * The whole of §4 in four steps: constants and inputs, then every element
 * in record order, then the LATCH writes into newState, then the outputs
 * are the last nOut signals.
 */
export function runBeat(program, state, inputs) {
  const { records, nIn, nOut, signals, nState, subs } = program;

  const sig = new Uint8Array(signals);
  sig[0] = 0;
  sig[1] = 1;
  for (let i = 0; i < nIn; i++) sig[2 + i] = getBit(inputs, i);

  const newState = new Uint8Array((nState + 7) >> 3);

  /* LATCH writes happen after every element, so they are queued as
     (state bit index, signal d) pairs and flushed at the end of §4 step 3.
     A REF's block of newState is written inline — state bits are disjoint
     by record order, so the two never collide. */
  const latchWrites = [];
  let cursor = 0; // next state bit, in record order (§4 state layout)
  let next = 2 + nIn;

  for (const r of records) {
    if (r.op === OP_NAND) {
      sig[next++] = 1 - (sig[r.a] & sig[r.b]);
    } else if (r.op === OP_LATCH) {
      sig[next++] = getBit(state, cursor); // previous beat's bit
      latchWrites.push(cursor, r.d);
      cursor++;
    } else {
      const sub = subs.get(`${r.cpu}:${r.id}`);
      const subState = sliceBits(state, cursor, sub.nState);
      const subInputs = new Uint8Array((r.nIns + 7) >> 3);
      for (let k = 0; k < r.nIns; k++) if (sig[r.ins[k]]) setBit(subInputs, k, 1);
      const subBeat = runBeat(sub, subState, subInputs);
      pasteBits(newState, cursor, subBeat.newState, sub.nState);
      /* `sig` is one entry per signal, not a packed vector — write the
         signal directly; `setBit` here would set a bit inside byte 0. */
      for (let k = 0; k < r.nOuts; k++) if (getBit(subBeat.outputs, k)) sig[next + k] = 1;
      next += r.nOuts;
      cursor += sub.nState;
    }
  }

  /* The cursor walks exactly the state layout §4 defines; a mismatch means
     compile and runBeat disagree, which is a bug, not bad input. */
  if (cursor !== nState) throw new Tap02Error("state layout does not match nState");
  for (let k = 0; k < latchWrites.length; k += 2) setBit(newState, latchWrites[k], sig[latchWrites[k + 1]]);

  const outputs = new Uint8Array((nOut + 7) >> 3);
  const base = signals - nOut;
  for (let k = 0; k < nOut; k++) if (sig[base + k]) setBit(outputs, k, 1);
  return { newState, outputs };
}

/** Combinational shortcut. Refuses a stateful circuit the way the chain's
    `eval` does (`has latch: use step`), rather than silently dropping state. */
export function evalCombinational(program, inputs) {
  if (program.nState > 0) throw new Tap02Error("circuit has state: use runBeat");
  return runBeat(program, new Uint8Array(0), inputs).outputs;
}
