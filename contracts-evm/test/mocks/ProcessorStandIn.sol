// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IRuleProcessor} from "../../src/IRuleProcessor.sol";
import {Split3} from "../../src/circuits/Split3.sol";
import {AmountAtLeast} from "../../src/circuits/AmountAtLeast.sol";
import {Tap02} from "../../src/Tap02.sol";

/// @title ProcessorStandIn - an EVM stand-in for the TapeOut processor.
///
/// **This is not hardware.** X Layer's TapeOut factory exists only on mainnet
/// (chain 196): probing it on testnet returns no code at all (docs/RESEARCH.md
/// section 17). Without it, Pago's rule path could not be exercised live on the
/// testnet the hackathon rules require development against.
///
/// What it is: a contract implementing the exact `IRuleProcessor` surface Pago
/// calls, whose `eval` runs the **real TAP-02 netlist bytes** of whichever
/// circuit is asked for through the same `Tap02` evaluator the test suite
/// proves bit-for-bit against a live mainnet processor (section 4). So on
/// testnet:
///
///   * `netlist(id)` returns the byte-for-byte netlist that will be taped out
///     on mainnet, and Pago stores its keccak256 (rule 5) - the identity is
///     real.
///   * `eval(id, inputs)` executes that netlist gate by gate; the verdict is
///     the netlist's, computed from the bytes, not a hard-coded answer.
///   * `circuitInfo(id)` reports the shape those bytes actually have.
///
/// It holds the same two circuits the real processor holds, at the same ids,
/// so a testnet deployment reads the same circuit id the mainnet one will,
/// and nothing about the wiring differs between the two chains except which
/// address `processor` points at. (`nextId()` is the one reading that does
/// differ - see the function below - and Pago never calls it.)
///
/// On mainnet tier 2 this address is replaced by the real taped-out processor;
/// nothing in Pago changes, only the constructor argument. The expected
/// codehash reference defaults to the recorded TapeOut implementation, so the
/// recorded processor satisfies rule 6's code check and `evaluatorPinned`
/// flips true - against this stand-in it stays false and links stay capped.
/// Every doc that shows this contract says "stand-in" - it is never presented
/// as hardware.
contract ProcessorStandIn is IRuleProcessor {
    /// Circuit 1 on the real processor: Split3, the 100% sum rule.
    uint256 internal constant SPLIT3_ID = 1;
    /// Circuit 2 on the real processor: AmountAtLeast, the amount threshold.
    /// Pago is deployed against this one.
    uint256 internal constant AMOUNT_ID = 2;

    bytes internal _split3Netlist;
    bytes internal _amountNetlist;

    constructor() {
        _split3Netlist = Split3.netlist();
        _amountNetlist = AmountAtLeast.netlist();
    }

    /// The id the next tape-out would receive: two circuits exist, so the
    /// third is next. This is NOT the reading a real processor gives:
    /// mainnet's implementation answers the circuit COUNT (verified live
    /// 2026-12-02 - ours reads 2 with two circuits, #340 reads 1 with one),
    /// so it would answer 2 here. Pago never calls `nextId`, so no
    /// deployment can tell the difference.
    function nextId() external pure returns (uint256) {
        return 3;
    }

    function circuitInfo(uint256 circuitId) external view returns (uint32 nIn, uint32 nOut, uint32 nState, uint32 gateCount) {
        (bytes memory nl, uint32 n) = _pick(circuitId);
        (uint256 nands,,) = Tap02.stats(nl);
        return (n, 1, 0, uint32(nands));
    }

    function netlist(uint256 circuitId) external view returns (bytes memory) {
        (bytes memory nl,) = _pick(circuitId);
        return nl;
    }

    /// Evaluate the netlist itself - not a shortcut through `holds()`. The
    /// inputs are LSB-first packed exactly as TAP-02 specifies; the output is
    /// the netlist's single bit as `abi.encode(bytes)`, which is what Pago's
    /// strict decoder (exact length, zero padding, payload 0 or 1) demands.
    function eval(uint256 circuitId, bytes calldata inputs) external view returns (bytes memory) {
        (bytes memory nl, uint32 nIn) = _pick(circuitId);
        require(inputs.length == (nIn + 7) / 8, "wrong input length");

        uint256 inBits;
        for (uint256 i; i < inputs.length; ++i) {
            inBits |= uint256(uint8(inputs[i])) << (8 * i);
        }

        uint256 outBits = Tap02.eval(nl, nIn, 1, inBits);
        // encodePacked: the payload must be exactly ONE byte. abi.encode of a
        // bytes1 would be a 32-byte payload and fail Pago's strict decoder.
        return abi.encodePacked(bytes1(uint8(outBits & 1)));
    }

    /// Which netlist and input width a circuit id maps to. Unknown ids revert
    /// exactly as a real processor does - `no such circuit` - because a stand-in
    /// that answered for a circuit it does not hold would hide a wrong id in
    /// every test that used one.
    function _pick(uint256 circuitId) private view returns (bytes memory nl, uint32 nIn) {
        if (circuitId == SPLIT3_ID) return (_split3Netlist, Split3.N_IN);
        if (circuitId == AMOUNT_ID) return (_amountNetlist, AmountAtLeast.N_IN);
        revert("no such circuit");
    }
}
