/* prove.js — the read-only prover: replay a link's circuit and compare it
   with the live processor, one vector at a time.

   What this file claims, and what it deliberately does not:

   It claims only "the browser's TAP-02 evaluator produced the same bytes the
   chain produced, for every vector enumerated". It does not claim the
   processor is honest about anything outside those vectors, and it does not
   claim the netlist is the *right* netlist — that is what `linkKeyOf` is for:
   the link stores keccak256 of its netlist, and this file recomputes it on
   chain (see `loadCircuit`), so the bytes being replayed are provably the
   bytes the link committed to.

   Every call here is an unsigned `eth_call`. No wallet, no key, no signature,
   nothing written. The module takes its transport as an argument (`ethCall`,
   `ethBatch`) so the page's failover RPC and a test's fake both work.

   Cost note for the reader: X Layer's public endpoint caps one `eth_call` at
   50,000,000 gas, and one `eval` of Split3 measures ~290k, so a batch of 100
   evaluations is what fits (measured live: 100 ok, 200 → -32003 out of gas).
   It also rejects a JSON-RPC batch longer than 10 with -32014, so the unit of
   work is 10 × 100 = 1,000 vectors per round trip (~4.7s measured). */

import { callData, decodeReturn, SEL } from "./abi.js?v=20261129a";
import {
  compile,
  evalCombinational,
  runBeat,
  packBits,
  bytesToHex,
  Tap02Error,
} from "./tap02.js?v=20261129a";

/* ── selectors ─────────────────────────────────────────────────────────────

   Pago's own (processor, circuitId, linkKeyOf, getLink, evaluatorPinned)
   already live in abi.js's SEL. These are the processor's and Multicall3's,
   all produced with `cast sig` and confirmed against the live contracts. */
export const PSEL = {
  processor: "0xce1b1d43", // processor()
  circuitId: "0x030c9d5c", // circuitId()
  circuitInfo: "0x084d60f1", // circuitInfo(uint256) -> (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount)
  netlist: "0x3fc4be56", // netlist(uint256) -> bytes
  eval: "0x934d06ea", // eval(uint256,bytes) -> bytes
  step: "0xe8281a1a", // step(uint256,bytes,bytes) -> (bytes newState, bytes outputs)
  aggregate3: "0x82ad56cb", // Multicall3.aggregate3((address,bool,bytes)[]) -> (bool,bytes)[]
};

/* ── encoding ────────────────────────────────────────────────────────────── */

export const encodeCircuitInfo = (circuitId) => callData(PSEL.circuitInfo, ["uint256"], [circuitId]);
export const decodeCircuitInfo = (data) => {
  const [nIn, nOut, nState, gateCount] = decodeReturn(["uint32", "uint32", "uint32", "uint32"], data);
  return { nIn: Number(nIn), nOut: Number(nOut), nState: Number(nState), gateCount: Number(gateCount) };
};

export const encodeNetlist = (circuitId) => callData(PSEL.netlist, ["uint256"], [circuitId]);
export const decodeNetlist = (data) => decodeReturn(["bytes"], data)[0];

export const encodeEval = (circuitId, inputsHex) => callData(PSEL.eval, ["uint256", "bytes"], [circuitId, inputsHex]);
export const decodeEvalReturn = (data) => decodeReturn(["bytes"], data)[0];

export const encodeStep = (circuitId, stateHex, inputsHex) =>
  callData(PSEL.step, ["uint256", "bytes", "bytes"], [circuitId, stateHex, inputsHex]);
export const decodeStepReturn = (data) => {
  const [newState, outputs] = decodeReturn(["bytes", "bytes"], data);
  return { newState, outputs };
};

/**
 * keccak256 of a netlist, computed *on chain* by `Pago.linkKeyOf`.
 *
 * The subtlety: `linkKeyOf(string)` hashes the UTF-8 bytes of its argument,
 * and a TAP-02 netlist is raw bytes, not text. Encoding the netlist as the
 * ABI type `bytes` lays out the same offset/length/payload a `string` would,
 * so the call data is wire-identical to passing the raw bytes — and the
 * contract then keccak256s exactly those bytes. abi.js's own `string` path
 * would run the value through TextEncoder and corrupt any non-UTF-8 byte, so
 * it must not be used here. Verified live: this returns the same value as
 * `cast keccak` on the raw netlist, and that equals the link's stored
 * `netlistHash`.
 */
export const encodeLinkKeyOf = (netlistHex) => callData(SEL.linkKeyOf, ["bytes"], [netlistHex]);
export const decodeLinkKeyOf = (data) => decodeReturn(["bytes32"], data)[0];

export const encodeGetLink = (linkId) => callData(SEL.getLink, ["string"], [linkId]);

const AGG_CALL_TYPES = [{ array: { struct: [["target", "address"], ["allowFailure", "bool"], ["callData", "bytes"]] } }];
const AGG_RESULT_TYPES = [{ array: { struct: [["success", "bool"], ["returnData", "bytes"]] } }];

export const encodeAggregate3 = (calls) => callData(PSEL.aggregate3, AGG_CALL_TYPES, [calls]);
export const decodeAggregate3 = (data) => decodeReturn(AGG_RESULT_TYPES, data)[0];

/* ── sizing ──────────────────────────────────────────────────────────────── */

/* Measured on X Layer mainnet (see the file header): 100 evaluations fit one
   `eth_call`, 200 do not. Halved automatically if the endpoint disagrees. */
export const EVALS_PER_AGG = 100;
/* The endpoint rejects a JSON-RPC batch longer than 10 (-32014). */
export const AGGS_PER_BATCH = 10;
/* 10 × 100. */
export const VECTORS_PER_ROUND = EVALS_PER_AGG * AGGS_PER_BATCH;

/* Refuse rather than enumerate: 2^20 vectors is ~80 minutes of endpoint time,
   which is a denial of service against a public RPC, not a proof. */
export const MAX_INPUT_BITS = 20;
export const MAX_VECTORS = 1 << MAX_INPUT_BITS;

/* Mismatches kept for display. The count is exact; only these are stored. */
export const MAX_REPORTED_MISMATCHES = 25;

/* ── loading a circuit ──────────────────────────────────────────────────── */

/**
 * Read a circuit's shape, its netlist, and the keccak of that netlist.
 *
 * `linkNetlistHash` — when given (it comes from `getLink` on the link being
 * proved) — is compared against the freshly computed one. A mismatch is not
 * thrown: the caller shows it, because "the link's netlist differs from the
 * processor's current netlist" is a finding, not a transport error.
 */
export async function loadCircuit({ ethCall, processor, circuitId, pago, linkNetlistHash }) {
  /* Three of the four reads are independent — the shape, the netlist and
     the pin verdict — so they go out together: against a slow or failing
     endpoint the whole load costs one failover chain instead of three.
     Only `linkKeyOf` waits, because its argument is the netlist itself. */
  const [infoRet, netlistRet, pinnedRet] = await Promise.all([
    ethCall(processor, encodeCircuitInfo(circuitId)),
    ethCall(processor, encodeNetlist(circuitId)),
    pago ? ethCall(pago, callData(SEL.evaluatorPinned, [], [])) : Promise.resolve(null),
  ]);
  const info = decodeCircuitInfo(infoRet);
  const netlist = decodeNetlist(netlistRet);
  const pinned = pinnedRet === null ? null : decodeReturn(["bool"], pinnedRet)[0];

  let netlistHash = null;
  if (pago) netlistHash = decodeLinkKeyOf(await ethCall(pago, encodeLinkKeyOf(netlist)));

  return {
    ...info,
    netlist,
    netlistHash,
    pinned,
    linkNetlistHash: linkNetlistHash || null,
    hashMatches: netlistHash && linkNetlistHash ? netlistHash.toLowerCase() === linkNetlistHash.toLowerCase() : null,
  };
}

/* ── the gate for a sequential circuit ──────────────────────────────────── */

/**
 * Ask the processor whether it implements `step`, the sequential entry point.
 *
 * A combinatorial circuit (nState = 0) never needs this. A stateful one does,
 * and "the selector appears in the bytecode" is not a confirmation — the
 * function has to actually answer. Returns `{confirmed, reason}`; a revert, a
 * short return or malformed data all mean not confirmed, and the caller must
 * refuse to guess rather than fall back to `eval` (which would silently drop
 * the state and produce answers that look fine and are wrong).
 */
export async function probeStep({ ethCall, processor, circuitId, nState }) {
  const stateHex = bytesToHex(packBits(0, Math.max(nState, 1)));
  const inputsHex = "0x00";
  try {
    const raw = await ethCall(processor, encodeStep(circuitId, stateHex, inputsHex));
    const { newState, outputs } = decodeStepReturn(raw);
    if (typeof newState !== "string" || typeof outputs !== "string") {
      return { confirmed: false, reason: "step() returned malformed data" };
    }
    return { confirmed: true, newState, outputs };
  } catch (err) {
    return { confirmed: false, reason: `step() does not answer: ${err.message}` };
  }
}

/* ── the proof ───────────────────────────────────────────────────────────── */

/**
 * Replay every vector of a circuit against the live processor.
 *
 * `onProgress({ phase, done, total, matched, mismatches })` is called after
 * every round trip so a progress bar can move. `shouldStop()` is polled
 * between rounds; returning true stops cleanly with `status: "cancelled"` —
 * a stopped proof reports what it had, never a partial "100%".
 *
 * Result shape:
 *   status        "ok" | "refused" | "cancelled" | "error"
 *   kind          "combinational" | "sequential"
 *   total         vectors enumerated
 *   matched       vectors where browser and chain agreed
 *   mismatches    [{ v, inputs, local, chain, why }] — first MAX_REPORTED
 *   refusedReason set when status is "refused"
 */
export async function runProof({
  ethCall,
  ethBatch,
  processor,
  circuitId,
  pago = null,
  linkId = null,
  linkNetlistHash = null,
  onProgress = null,
  shouldStop = null,
}) {
  const started = Date.now();
  const stop = () => (typeof shouldStop === "function" && shouldStop() === true);

  const report = (phase, done, total, matched, mismatches) => {
    if (typeof onProgress === "function") {
      onProgress({ phase, done, total, matched, mismatches, elapsedMs: Date.now() - started });
    }
  };

  let circuit;
  try {
    report("loading", 0, 0, 0, 0);
    circuit = await loadCircuit({ ethCall, processor, circuitId, pago, linkNetlistHash });
  } catch (err) {
    return { status: "error", reason: `could not read circuit ${circuitId}: ${err.message}` };
  }

  const { nIn, nOut, nState, gateCount, netlist, netlistHash, pinned, hashMatches } = circuit;

  /* Decode and validate the netlist in the browser before anything is asked
     of the chain — §7 requirement 1: bound the netlist before running it. */
  let program;
  let localState = null;
  let localGates = null;
  try {
    program = compile(netlist, nIn, nOut);
    localState = program.nState;
    localGates = program.gates;
  } catch (err) {
    if (err instanceof Tap02Error) {
      return {
        status: "refused",
        kind: nState > 0 ? "sequential" : "combinational",
        reason: `the browser cannot validate this netlist: ${err.message}`,
        nIn, nOut, nState, gateCount, netlistHash, pinned, hashMatches,
      };
    }
    throw err;
  }

  /* The browser's own count must agree with the chain's, or one of the two is
     reading a different netlist — reported, not silently trusted. */
  const crossChecked = localState === nState && localGates === gateCount;

  const base = {
    processor,
    circuitId: Number(circuitId),
    netlistBytes: (netlist.length - 2) / 2,
    netlistHash,
    linkNetlistHash,
    hashMatches,
    pinned,
    nIn, nOut, nState, gateCount,
    localState, localGates, crossChecked,
  };

  /* ── the sequential gate ───────────────────────────────────────────────
     A stateful circuit's transitions are (state, input) pairs, and only
     `step` can evaluate them — `eval` refuses state outright, and pretending
     otherwise would silently drop memory and produce answers that look fine
     and are wrong. So the ABI is probed first, and a stateful circuit is
     never enumerated unattended: 2^(nState + nIn) is astronomically large
     for any real sequential netlist (the testnet stand-in alone would be
     2^632). Both refusals say exactly what happened. */
  if (nState > 0) {
    report("probing step", 0, 0, 0, 0);
    const probe = await probeStep({ ethCall, processor, circuitId, nState });
    if (!probe.confirmed) {
      return {
        ...base,
        status: "refused",
        kind: "sequential",
        refusedReason: "sequential circuit — step() ABI not confirmed; refusing to guess",
        probeReason: probe.reason,
        reason: `sequential circuit — step() ABI not confirmed; refusing to guess (${probe.reason})`,
      };
    }
    const transitions = 2n ** BigInt(nState + nIn);
    return {
      ...base,
      status: "refused",
      kind: "sequential",
      refusedReason: `sequential circuit — ${transitions} transitions exceed the enumeration cap`,
      probeReason: `step() answered: newState ${probe.newState}, outputs ${probe.outputs}`,
      reason:
        `sequential circuit: ${nState} state bits × ${nIn} inputs = ${transitions} transitions, ` +
        `above the ${MAX_VECTORS} cap. step() was probed and answered, so the ABI is confirmed; ` +
        `the refusal is about size, not about the interface.`,
      stateBits: nState,
      transitions: transitions.toString(),
    };
  }

  /* ── combinatorial enumeration ───────────────────────────────────────── */
  const total = 1 << nIn;
  if (nIn > MAX_INPUT_BITS || total > MAX_VECTORS) {
    return {
      ...base,
      status: "refused",
      kind: "combinational",
      refusedReason: `circuit has ${nIn} inputs (2^${nIn} vectors); the page enumerates at most 2^${MAX_INPUT_BITS}`,
      reason: `refusing to enumerate 2^${nIn} vectors against a public endpoint`,
    };
  }

  let matched = 0;
  let mismatchCount = 0;
  const mismatches = [];
  let perAgg = EVALS_PER_AGG;
  let batches = 0;

  for (let lo = 0; lo < total; ) {
    if (stop()) {
      return {
        ...base, status: "cancelled", kind: "combinational",
        total, matched, mismatchCount, mismatches, batches,
        reason: `stopped after ${matched + mismatchCount} of ${total} vectors`,
      };
    }

    /* One JSON-RPC batch = AGGS_PER_ROUND aggregate3 calls, each with up to
       `perAgg` evaluations. `perAgg` halves if the endpoint says the gas
       ceiling was hit — a bigger circuit costs more gas per vector. */
    const roundSize = perAgg * AGGS_PER_BATCH;
    const chunk = Math.min(roundSize, total - lo);
    const aggs = [];
    for (let start = lo; start < lo + chunk; start += perAgg) {
      const rows = [];
      for (let v = start; v < Math.min(start + perAgg, lo + chunk); v++) {
        rows.push({ target: processor, allowFailure: true, callData: encodeEval(circuitId, bytesToHex(packBits(v, nIn))) });
      }
      aggs.push(["eth_call", [{ to: multicall3Address(), data: encodeAggregate3(rows) }, "latest"]]);
    }

    let results;
    try {
      results = await ethBatch(aggs);
      batches++;
    } catch (err) {
      if (perAgg > 1 && /out of gas|gas required/i.test(err.message || "")) {
        perAgg = Math.max(1, Math.floor(perAgg / 2));
        continue; // retry this same window with smaller aggregates
      }
      return {
        ...base, status: "error", kind: "combinational",
        total, matched, mismatchCount, mismatches, batches,
        reason: `round trip failed: ${err.message}`,
      };
    }

    /* Walk the aggregates in the order they were built, so vector `v` lines
       up with the index it was encoded at. */
    let index = 0;
    for (const raw of results) {
      let rows;
      try {
        rows = decodeAggregate3(raw);
      } catch (err) {
        return {
          ...base, status: "error", kind: "combinational",
          total, matched, mismatchCount, mismatches, batches,
          reason: `malformed aggregate3 reply: ${err.message}`,
        };
      }
      for (const row of rows) {
        const v = lo + index;
        index++;
        const bits = packBits(v, nIn);
        const inputsHex = bytesToHex(bits);
        const local = bytesToHex(evalCombinational(program, bits));
        if (!row.success) {
          mismatchCount++;
          if (mismatches.length < MAX_REPORTED_MISMATCHES) {
            mismatches.push({ v, inputs: inputsHex, local, chain: null, why: "the chain's eval reverted" });
          }
        } else {
          const chain = decodeEvalReturn(row.returnData);
          if (chain.toLowerCase() === local.toLowerCase()) {
            matched++;
          } else {
            mismatchCount++;
            if (mismatches.length < MAX_REPORTED_MISMATCHES) {
              mismatches.push({ v, inputs: inputsHex, local, chain, why: "different output bits" });
            }
          }
        }
      }
    }

    lo += chunk;
    report("proving", lo, total, matched, mismatchCount);
  }

  return {
    ...base,
    status: "ok",
    kind: "combinational",
    total,
    matched,
    mismatchCount,
    mismatches,
    batches,
    perAggUsed: perAgg,
    elapsedMs: Date.now() - started,
    reason: mismatchCount === 0 ? null : `${mismatchCount} of ${total} vectors disagreed`,
  };
}

/* Multicall3 is deployed at the same address on every EVM chain, including
   X Layer mainnet and testnet (codesize 3808, verified live). It is read
   here rather than taken from config because it is a chain constant, not a
   deployment choice. */
function multicall3Address() {
  return "0xcA11bde05977b3631167028862bE2a173976CA11";
}
