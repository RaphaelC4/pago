// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title AmountAtLeast - "the invoice reaches 500 steps" as a TAP-02 netlist.
///
/// **The rule.** A payout may only use the *rule* table when the credited
/// amount reaches the threshold. Below it the default table pays; at or above
/// it the rule table does. The threshold is enforced by published hardware
/// rather than by contract code a reader has to trust, and it is not a number
/// the contract checks anywhere else - so reading the netlist is reading the
/// whole rule.
///
/// **The encoding.** One input field: the credited amount divided by `STEP`,
/// ten bits, LSB-first exactly as TAP-02 packs them:
///
///   inputs 0..9   amount in steps (bit 0 = 1 step, bit 9 = 512 steps)
///
/// One output: 1 when the amount reaches `THRESHOLD` steps, 0 otherwise.
///
/// **Why steps and not raw base units.** `pUSD`, `USDG` and `USDt0` carry six
/// decimals, so one step of `1e6` base units is exactly 1.00 of the currency
/// and the rule reads "500 or more". The raw amount needs 30+ bits, which no
/// exhaustively enumerable circuit could hold; ten bits buy a $0-$1,023.99
/// window at 1.00 resolution and a whole input space of 2^10 = 1,024 vectors.
/// Anything wider clamps to the top step, which still passes, so a large
/// invoice can never wrap around into a false reject.
///
/// **Why the threshold lives in the netlist.** A threshold supplied per link
/// would make the hardware a bare comparator and push the actual rule back
/// into contract code. Baked in, the constant is part of the byte string that
/// `netlist()` hashes into every link, so the number a judge reads off the
/// chain is the number the gates were built from.
///
/// **How it is built.** A carry chain only. The circuit computes
/// `x + ~THRESHOLD + 1` - which is `x - THRESHOLD` in two's complement over
/// ten bits - and takes the carry out of the top bit, because that carry is 1
/// exactly when `x >= THRESHOLD`. The sum bits are never read: a carry into
/// bit *i* depends only on the bits below *i* and the constants, never on a
/// sum, so leaving them out cannot change the answer and keeps every gate on
/// the path to the output. Everything is built from NAND gates only, which is
/// all TAP-02 accepts:
///
///   OR(a, b)  = NAND(NAND(a,a), NAND(b,b))   3 NAND
///   AND(a, b) = NAND(NAND(a,b), NAND(a,b))   2 NAND
///
/// The netlist is computed by `netlist()` rather than pasted in as hex: a
/// literal byte string cannot be audited for correctness, while this function
/// can be read next to the arithmetic it encodes, and `AmountAtLeast.t.sol`
/// proves the two agree on every one of the 1,024 possible inputs.
library AmountAtLeast {
    /// Inputs: one ten-bit amount field.
    uint32 internal constant N_IN = 10;
    /// Outputs: one bit, "at or above the threshold?".
    uint32 internal constant N_OUT = 1;

    /// One step, in the invoiced token's base units: 10^6. On the six-decimal
    /// stablecoins Pago accepts that is exactly 1.00 of the currency.
    uint256 internal constant STEP = 1e6;

    /// The rule: the credited amount reaches 500 steps, i.e. 500 * 10^6 base
    /// units. In a six-decimal stablecoin that is 500.00.
    uint256 internal constant THRESHOLD = 500;

    /// Widest amount the input word can carry. Pago clamps to this before the
    /// call, so a larger invoice is represented as the top step - which is at
    /// or above the threshold and therefore still passes.
    uint256 internal constant MAX_STEPS = (uint256(1) << N_IN) - 1;

    /// Exact gate count of `netlist()`, asserted by the test suite.
    uint256 internal constant NAND_COUNT = 16;

    error StepsOutOfRange(uint256 steps);

    /// Netlist builder: the byte string under construction plus the index the
    /// next gate's output will occupy (TAP-02 signals start at 2 + N_IN, since
    /// 0 and 1 are the constants and then come the inputs).
    struct Builder {
        bytes nl;
        uint256 next;
    }

    // ── public surface ─────────────────────────────────────────────────────

    /// The TAP-02 netlist to tape out. Pure, so the same bytes are produced
    /// onchain, offchain and in tests with no chance of drift.
    function netlist() internal pure returns (bytes memory) {
        Builder memory t;
        t.nl = new bytes(0);
        t.next = 2 + uint256(N_IN);

        // Carry chain of `x + ~THRESHOLD + 1`, i.e. `x - THRESHOLD` in two's
        // complement over N_IN bits. `~THRESHOLD` is 1023 - 500 = 523 =
        // 0b1000001011 and the incoming carry is 1, so per bit:
        //
        //   bit 0, 1  x + 1 + 1 always carries -> constant 1, no gate
        //   bit 2     carry = x2 (0 + 1 with carry 1)      -> no gate
        //   bit 3     carry = x3 OR  x2                    -> 3 NAND
        //   bit 4..8  carry = xi AND carry                  -> 2 NAND each
        //   bit 9     carry = x9 OR  carry                  -> 3 NAND
        //
        // The OR of bit 9 is the last record written, which is what makes it
        // the netlist's single output.
        uint256 carry = 2 + 2; // carry out of bit 2 is the input x2
        carry = _or(t, 2 + 3, carry); // bit 3
        carry = _and(t, 2 + 4, carry); // bit 4
        carry = _and(t, 2 + 5, carry); // bit 5
        carry = _and(t, 2 + 6, carry); // bit 6
        carry = _and(t, 2 + 7, carry); // bit 7
        carry = _and(t, 2 + 8, carry); // bit 8
        carry = _or(t, 2 + 9, carry); // bit 9 -> the output

        return t.nl;
    }

    /// The rule itself, in ordinary arithmetic. This is the statement the
    /// netlist is checked against; the two agreeing on all 1,024 inputs is
    /// what makes the taped-out hardware trustworthy.
    function holds(uint256 steps) internal pure returns (bool) {
        return steps >= THRESHOLD;
    }

    /// A token amount in base units -> the steps the circuit is given.
    function stepsOf(uint256 amount) internal pure returns (uint256) {
        return amount / STEP;
    }

    /// Clamp an amount to what the input word can carry. Anything at or above
    /// the top step passes the rule, so clamping never changes a verdict.
    function clamp(uint256 steps) internal pure returns (uint256) {
        return steps > MAX_STEPS ? MAX_STEPS : steps;
    }

    // ── gate primitives ────────────────────────────────────────────────────

    function _nand(Builder memory t, uint256 x, uint256 y) private pure returns (uint256 id) {
        t.nl = abi.encodePacked(t.nl, bytes1(0x00), _u24(x), _u24(y));
        id = t.next;
        t.next = id + 1;
    }

    function _and(Builder memory t, uint256 x, uint256 y) private pure returns (uint256) {
        uint256 n = _nand(t, x, y);
        return _nand(t, n, n); // NAND(NAND(x,y), NAND(x,y)) = AND(x,y)
    }

    function _or(Builder memory t, uint256 x, uint256 y) private pure returns (uint256) {
        uint256 nx = _nand(t, x, x);
        uint256 ny = _nand(t, y, y);
        return _nand(t, nx, ny); // NAND(NOT x, NOT y) = OR(x,y)
    }

    function _u24(uint256 v) private pure returns (bytes memory b) {
        b = new bytes(3);
        b[0] = bytes1(uint8(v >> 16));
        b[1] = bytes1(uint8(v >> 8));
        b[2] = bytes1(uint8(v));
    }
}
