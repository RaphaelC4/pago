// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {Pago} from "../src/Pago.sol";
import {IRuleProcessor} from "../src/IRuleProcessor.sol";

interface IERC20View {
    function balanceOf(address) external view returns (uint256);
    function approve(address spender, uint256 amount) external returns (bool);
}

/// The circuit-2 Pago against X Layer MAINNET state: a fresh Pago judging
/// AmountAtLeast (circuit id 2) on the processor that hosts it, with BOTH
/// verdict sides exercised end to end - create, pay, claim - on a fork of
/// chain 196.
///
/// This is the free rehearsal for the live circuit-2 leg. The processor,
/// beacon, implementation and both circuits are the REAL mainnet ones (the
/// fork copies their state), so `eval(2, inputs)` below runs the actual
/// taped-out hardware code against the actual netlist bytes. Nothing is
/// broadcast; every balance comes from `deal`.
///
/// Two links, SAME two tables fixed at creation, only the amount differs:
///   - reject: 0.1 USD0 -> 0 steps < 500 -> the circuit refuses -> the
///     DEFAULT table pays (payee 100% of the remainder);
///   - accept: 0.6 USD0 -> 600 steps >= 500 -> the circuit accepts -> the
///     RULE table pays (50/30/20).
/// The verdict is the ONLY thing that differs between them - which is the
/// amount-threshold rule changing who gets paid, on real mainnet hardware.
contract Circuit2ForkTest is Test {
    address constant USDT0 = 0x779Ded0c9e1022225f8E0630b35a9b54bE713736;

    // The processor that hosts BOTH taped-out circuits (tier-2 run
    // 2026-11-20, Split3 as circuit 1; AmountAtLeast taped out onto it
    // 2026-12-02 as circuit 2), and the references recorded offchain for
    // it. Deliberately literals, exactly as the deploy script uses them:
    // the point is they were recorded by our own probe, never read live
    // from the fork.
    address constant PROCESSOR = 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4;
    bytes32 constant RECORDED_SHELL = 0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545;
    address constant BEACON = 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C;
    address constant IMPL = 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2;
    bytes32 constant RECORDED_IMPL = 0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30;

    uint256 constant CIRCUIT_ID = 2;
    /// AMOUNT_STEP is 1e6 base units = ONE whole 6-decimal token, so steps
    /// are whole tokens and the taped threshold of 500 steps is 500 tokens.
    /// 400 USD0 -> 400 steps < 500: below the threshold, circuit refuses.
    /// This mirrors testnet link pago-261201-212835-b (400.00) exactly.
    uint256 constant AMOUNT_BELOW = 400_000_000;
    /// 500 USD0 -> 500 steps: AT the threshold, circuit accepts (the
    /// comparison is inclusive). Mirrors testnet link pago-261201-212835-a
    /// (500.00) - same tables, same amounts, but on real mainnet hardware.
    uint256 constant AMOUNT_ABOVE = 500_000_000;

    Pago internal pago;
    address internal payee;
    address internal payer;
    address internal feeAccount;
    address internal seat2;
    address internal seat3;

    function setUp() public {
        vm.createSelectFork(vm.envString("XLAYER_RPC"));

        // A fresh Pago compiled from the CURRENT source - the one that
        // derives the evaluator inputs from the credited amount - deployed
        // against the genuine processor with circuit id 2, exactly as the
        // deploy script will. One token is enough for these two cases.
        Pago.TokenConfig[] memory configs = new Pago.TokenConfig[](1);
        configs[0] = Pago.TokenConfig({token: USDT0, decimals_: 6, unpinnedCap: 10_000_000_000});
        feeAccount = makeAddr("fee account");
        pago = new Pago(configs, feeAccount, PROCESSOR, CIRCUIT_ID, RECORDED_SHELL, BEACON, IMPL, RECORDED_IMPL);

        assertTrue(pago.evaluatorPinned(), "the genuine references must pin on the genuine chain");
        assertEq(pago.circuitId(), CIRCUIT_ID, "this Pago must judge circuit 2");

        payee = makeAddr("payee");
        payer = makeAddr("payer");
        seat2 = makeAddr("rule seat 2");
        seat3 = makeAddr("rule seat 3");
        deal(USDT0, payer, 1_000e6); // cheatcode money, never real - covers both links
    }

    // ── the two verdict sides ──────────────────────────────────────────────

    /// Below the threshold the taped circuit refuses, and the payout is the
    /// DEFAULT table - the payee's 100%, minus the fee. The rule table is
    /// right there, summing to exactly 100%, and still not paid: only the
    /// verdict selects.
    function test_belowThresholdTheDefaultTablePays() public {
        _create("c2-fork-reject", AMOUNT_BELOW);
        _pay("c2-fork-reject", AMOUNT_BELOW);

        bytes32 key = pago.linkKeyOf("c2-fork-reject");
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(key, 398_000_000, 2_000_000, false);
        vm.prank(payee);
        pago.claim("c2-fork-reject");

        assertEq(IERC20View(USDT0).balanceOf(payee), 398_000_000, "default table: payee receives the full remainder");
        assertEq(IERC20View(USDT0).balanceOf(seat2), 0, "rule seat 2 must be paid nothing");
        assertEq(IERC20View(USDT0).balanceOf(seat3), 0, "rule seat 3 must be paid nothing");
        assertEq(IERC20View(USDT0).balanceOf(feeAccount), 2_000_000, "fee account receives the 0.5% fee");
        assertEq(IERC20View(USDT0).balanceOf(address(pago)), 0, "nothing may remain in escrow");
        console.log("circuit 2 REJECT (below threshold): default table paid");
    }

    /// At the threshold the same circuit accepts - on the SAME tables - and
    /// the RULE table pays: payee 50%, seat 2 30%, seat 3 20% of the
    /// post-fee amount. This is the amount-threshold rule changing who gets
    /// paid, on real mainnet hardware.
    function test_atThresholdTheRuleTablePays() public {
        _create("c2-fork-accept", AMOUNT_ABOVE);
        _pay("c2-fork-accept", AMOUNT_ABOVE);

        bytes32 key = pago.linkKeyOf("c2-fork-accept");
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(key, 497_500_000, 2_500_000, true);
        vm.prank(payee);
        pago.claim("c2-fork-accept");

        assertEq(IERC20View(USDT0).balanceOf(payee), 248_750_000, "rule table: payee receives 50% of 497,500,000");
        assertEq(IERC20View(USDT0).balanceOf(seat2), 149_250_000, "rule table: seat 2 receives 30%");
        assertEq(IERC20View(USDT0).balanceOf(seat3), 99_500_000, "rule table: seat 3 receives 20%");
        assertEq(IERC20View(USDT0).balanceOf(feeAccount), 2_500_000, "fee account receives the 0.5% fee");
        assertEq(IERC20View(USDT0).balanceOf(address(pago)), 0, "nothing may remain in escrow");
        console.log("circuit 2 ACCEPT (at threshold): rule table paid");
    }

    // ── the identity the link is judged under ──────────────────────────────

    /// Rule 5: every link stores the netlist identity it was created under,
    /// read from the processor - the real AmountAtLeast bytes, not a copy
    /// this test could have made up. The terms hash binds the payer to that
    /// identity too (rule 4).
    function test_linkStoresTheRealNetlistIdentity() public {
        _create("c2-fork-netlist", AMOUNT_BELOW);

        bytes memory nl = IRuleProcessor(PROCESSOR).netlist(CIRCUIT_ID);
        assertEq(nl.length, 112, "the processor serves AmountAtLeast's 112-byte netlist");
        (, Pago.Link memory l) = pago.getLink("c2-fork-netlist");
        assertEq(l.netlistHash, keccak256(nl), "the link records the real netlist identity");
    }

    // ── helpers ────────────────────────────────────────────────────────────

    /// Both links carry the SAME tables: the default pays the payee 100%,
    /// the rule candidate splits 50/30/20 across three seats. Only the
    /// amount - and with it the circuit's verdict - differs.
    function _create(string memory id, uint256 amount) internal {
        vm.prank(payee);
        pago.createLink(
            id,
            amount,
            USDT0,
            "mainnet fork: circuit 2 amount threshold",
            0,
            _split(payee, address(0), address(0), 20, 0, 0),
            _split(payee, seat2, seat3, 10, 6, 4)
        );
    }

    function _pay(string memory id, uint256 amount) internal {
        bytes32 terms = pago.termsHash(id); // read BEFORE the prank
        vm.startPrank(payer);
        IERC20View(USDT0).approve(address(pago), amount);
        pago.pay(id, amount, terms);
        vm.stopPrank();
    }

    /// Three seats in 5% steps: a zero share requires a zero recipient.
    function _split(address r0, address r1, address r2, uint8 s0, uint8 s1, uint8 s2)
        internal
        pure
        returns (Pago.Split memory s)
    {
        s.recipients = [r0, r1, r2];
        s.shares = [s0, s1, s2];
    }
}
