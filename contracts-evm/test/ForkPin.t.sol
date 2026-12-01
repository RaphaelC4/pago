// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {Pago} from "../src/Pago.sol";
import {AmountAtLeast} from "../src/circuits/AmountAtLeast.sol";
import {MockBeacon} from "./mocks/MockBeacon.sol";
import {MockToken} from "./mocks/MockToken.sol";

interface ICircuits {
    function tapeout(bytes calldata, uint32, uint32) external payable returns (uint256);
    function TAPEOUT_FEE() external view returns (uint256);
    function circuitInfo(uint256) external view returns (uint32, uint32, uint32, uint32);
    function netlist(uint256) external view returns (bytes memory);
}

interface ITransistors {
    function mint(uint256 id, uint256 amount) external payable;
    function protocolFee() external view returns (uint256);
    function mintPrice() external view returns (uint256);
}

interface IBem {
    function approve(address spender, uint256 amount) external;
}

/// Rule 6's two-leg implementation check against the genuine X Layer mainnet
/// chain: the recorded processor shell (the processor every mainnet Pago is
/// pinned to - DEPLOYMENTS.md), the recorded circuit beacon and the recorded
/// circuit implementation (docs/RESEARCH.md section 18), plus the Q4 swap
/// case - moving what sits behind the proxy must flip the flag false.
///
/// Runs against a local fork of chain 196. No transaction is ever broadcast:
/// the only writes are a cheatcode-funded transistor mint and `tapeout`
/// (AmountAtLeast as circuit 2 - only when the forked chain predates the
/// 2026-12-02 mainnet tape-out) plus `vm.etch`, all confined to this test's
/// local fork state.
contract ForkPinTest is Test {
    // The processor every mainnet Pago is pinned to (DEPLOYMENTS.md): a
    // 295-byte beacon-proxy shell created by the TapeOut factory on
    // 2026-11-20. NOTE: processor #340 (RESEARCH §18) carries the same
    // beacon and implementation but a different shell, and its transistors
    // supply cap (10,000, exhausted) makes a tape-out there impossible -
    // which is why this file pins our own processor instead.
    address constant PROCESSOR = 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4;
    // The beacon hardcoded inside that shell (its EIP-1967 slot and PUSH32).
    address constant BEACON = 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C;
    // The implementation the beacon's public getter reports.
    address constant IMPL = 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2;
    // This processor's transistors contract (its `transistors()` getter):
    // ERC-1155 id 0, and tapeout burns one per NAND (16 for AmountAtLeast).
    // Created after the fee switch, so its mint charges BEM, not native.
    address constant TRANSISTORS = 0x96bCbd899f9D422b7051C492213DBEC68699B798;
    // The factory's fee token (8 decimals) - what this processor's mint takes.
    address constant BEM = 0x60e62Efa9405d6873C5deaBD4E6CC91c25363952;

    // Recorded references, deliberately literals: the point of the check is
    // that these were recorded offchain, never read live from the fork
    // under test. The shell hash was probed 2026-11-20 (DEPLOYMENTS.md);
    // beacon and implementation hashes are §18's 2026-11-18 probes.
    bytes32 constant RECORDED_SHELL = 0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545;
    bytes32 constant RECORDED_IMPL = 0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30;

    MockToken internal token;

    function setUp() public {
        vm.createSelectFork(vm.envString("XLAYER_RPC"));
        token = new MockToken("Fork USD", "fkUSD", 6);
    }

    /// One deployment of Pago against whatever the fork currently holds at
    /// PROCESSOR and BEACON, with both recorded references. `circuitId` is
    /// never read by the pin check (only at createLink/claim), so the
    /// pin-only tests pass 1 - the circuit this processor serves on the
    /// real chain - while the swap test passes the circuit its helper
    /// resolves (already on the chain, or taped out inside the fork).
    function _deploy(uint256 circuitId) internal returns (Pago p) {
        Pago.TokenConfig[] memory configs = new Pago.TokenConfig[](1);
        configs[0] = Pago.TokenConfig({token: address(token), decimals_: 6, unpinnedCap: 10_000_000_000});
        p = new Pago(configs, makeAddr("fee"), PROCESSOR, circuitId, RECORDED_SHELL, BEACON, IMPL, RECORDED_IMPL);
    }

    function test_theGenuineChainPins() public {
        // Sanity: the fork really is the chain these references came from.
        assertEq(PROCESSOR.codehash, RECORDED_SHELL, "forked shell must match the recorded probe");
        assertEq(IMPL.codehash, RECORDED_IMPL, "forked implementation must match the recorded probe");

        Pago p = _deploy(1);
        assertTrue(p.evaluatorPinned(), "genuine shell + genuine beacon-reported implementation pins");
        console.log("evaluatorPinned on the genuine chain:", p.evaluatorPinned());
    }

    function test_beaconGetterIsReachableFromTheConstructor() public view {
        // Leg 2's raw material: the beacon answers implementation() onchain.
        (bool ok, bytes memory ret) = BEACON.staticcall(abi.encodeWithSignature("implementation()"));
        assertTrue(ok, "beacon.implementation() must succeed");
        assertEq(ret.length, 32, "one address, ABI encoded");
        assertEq(address(uint160(uint256(bytes32(ret)))), IMPL, "the getter must report the recorded implementation");
    }

    /// Q4's swap case: keep the shell identical, move what sits behind the
    /// proxy - the flag must flip to false. Implemented by `vm.etch`-ing a
    /// code-only beacon over BEACON that returns a different address from its
    /// runtime code (PUSH32 addr / MSTORE / RETURN), so nothing but the
    /// beacon's code differs from the genuine chain.
    function test_swappingTheImplementationBehindTheProxyFlipsTheFlagFalse() public {
        assertTrue(_deploy(1).evaluatorPinned(), "precondition: the genuine chain pins");

        address otherImpl = makeAddr("some other implementation");
        vm.etch(BEACON, _constBeaconCode(otherImpl));

        Pago p = _deploy(1);
        assertFalse(p.evaluatorPinned(), "a beacon reporting different code must never pin");
        console.log("evaluatorPinned after the swap:", p.evaluatorPinned());

        // And the swap is visible to anyone: the getter now says otherwise.
        (bool ok, bytes memory ret) = BEACON.staticcall(abi.encodeWithSignature("implementation()"));
        assertTrue(ok, "the swapped beacon still answers");
        assertEq(address(uint160(uint256(bytes32(ret)))), otherImpl, "the swapped beacon reports the other address");
    }

    /// Leg 1 in isolation: identical beacon, corrupted shell. Etching over the
    /// processor changes its codehash, so the first leg fails even though the
    /// beacon half of the chain is untouched.
    function test_aChangedShellNeverPins() public {
        address otherShell = makeAddr("some other shell");
        vm.etch(PROCESSOR, _constBeaconCode(otherShell)); // any code that is not the recorded shell

        Pago p = _deploy(1);
        assertFalse(p.evaluatorPinned(), "a shell whose hash is not the recorded one must never pin");
    }

    /// The live re-check, end to end against the genuine chain: circuit 2
    /// (AmountAtLeast) is served by our processor - on the real chain since
    /// the 2026-12-02 tape-out, or taped out inside this fork when the
    /// fork predates it - then
    /// a link at EXACTLY the $500 threshold is created, paid and claimed
    /// while BOTH legs pass (the rule table is paid - proof the real
    /// evaluator was consulted), THEN the beacon is swapped. On the SAME
    /// deployment the flag flips false at the next read - it was never a
    /// stored bool - so the next claim uses the default split, and a link
    /// created after the swap is capped. No transaction is broadcast: the
    /// mint, `tapeout` and `vm.etch` change only this test's local fork
    /// state.
    function test_swapAfterTheLinkExistsForcesDefaultSplitAndCap() public {
        Pago p = _deploy(_tapeOutAmountAtLeast());
        assertTrue(p.evaluatorPinned(), "precondition: genuine shell + genuine implementation pins");

        address creator = makeAddr("creator");
        address payer = makeAddr("payer");
        address relayer = makeAddr("relayer");

        // ── link A: created, paid and claimed WHILE the check passes ─────
        // $500 exactly = 500 steps = inputs 0xf401 (LSB-first), the
        // boundary AmountAtLeast answers 1 to - its exhaustive 1,024-vector
        // test pins 499 to 0 and 500 to 1. Rule 15/3/2 (sum 20 = 100%).
        address carolA = makeAddr("carolA");
        vm.prank(creator);
        p.createLink(
            "fork-rule",
            500_000_000,
            address(token),
            "claimed while pinned",
            0,
            _split(carolA, address(0), address(0), 20, 0, 0),
            _split(carolA, makeAddr("seatA1"), makeAddr("seatA2"), 15, 3, 2)
        );
        _payTo(p, "fork-rule", payer, 500_000_000);

        // Fee 0.5% = 2,500,000; payout 497,500,000 split 75/15/10.
        bytes32 keyA = p.linkKeyOf("fork-rule");
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(keyA, 497_500_000, 2_500_000, true); // usedRuleSplit = true
        vm.prank(relayer);
        p.claim("fork-rule");
        assertEq(token.balanceOf(carolA), 373_125_000, "rule seat 1: 75% - the genuine evaluator said yes");
        assertEq(token.balanceOf(makeAddr("seatA1")), 74_625_000, "rule seat 2: 15%");
        assertEq(token.balanceOf(makeAddr("seatA2")), 49_750_000, "rule seat 3: 10%");

        // ── link B: created and paid WHILE the check still passes ────────
        // Same tables, different seats. It stays unpaid until after the
        // swap: on the genuine chain the shell reads its netlist THROUGH the
        // beacon, so a swapped beacon would make rule 5 refuse a new link
        // ("netlist is unreadable") before rule 6's cap is even reached -
        // correct behaviour, but it would hide the case under test here.
        address carolB = makeAddr("carolB");
        vm.prank(creator);
        p.createLink(
            "fork-default",
            500_000_000,
            address(token),
            "claimed after the swap",
            0,
            _split(carolB, address(0), address(0), 20, 0, 0),
            _split(carolB, makeAddr("seatB1"), makeAddr("seatB2"), 15, 3, 2)
        );
        _payTo(p, "fork-default", payer, 500_000_000);

        // ── the swap: only the beacon's code changes on this fork ────────
        address otherImpl = makeAddr("some other implementation");
        vm.etch(BEACON, _constBeaconCode(otherImpl));
        assertFalse(p.evaluatorPinned(), "the SAME deployment must flip false at the next read");

        // ── claim link B AFTER the swap: the rule table must be ignored ──
        bytes32 keyB = p.linkKeyOf("fork-default");
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(keyB, 497_500_000, 2_500_000, false); // usedRuleSplit = false
        vm.prank(relayer);
        p.claim("fork-default");
        assertEq(token.balanceOf(carolB), 497_500_000, "the default split applies after the swap");
        assertEq(token.balanceOf(makeAddr("seatB1")), 0, "no rule seat may be paid while unpinned");
        assertEq(token.balanceOf(makeAddr("seatB2")), 0, "no rule seat may be paid while unpinned");
        assertEq(token.balanceOf(makeAddr("fee")), 5_000_000, "both claims took the 0.5% fee");

        // ── and the cap applies to new links on the same deployment ──────
        // Rule 6's cap is checked BEFORE rule 5's netlist read, so this
        // reverts with the cap message even though the swapped beacon has
        // already made the netlist unreadable on this chain. The cap is read
        // into a local first: as an argument it would be its own call and
        // swallow the expectRevert.
        uint256 cap = p.MAX_LINK_AMOUNT_UNPINNED(address(token));
        vm.prank(creator);
        vm.expectRevert("unpinned evaluator: link amount above cap");
        p.createLink(
            "fork-over",
            cap + 1,
            address(token),
            "above the cap",
            0,
            _split(carolB, address(0), address(0), 20, 0, 0),
            _split(carolB, makeAddr("seatB1"), makeAddr("seatB2"), 15, 3, 2)
        );
        console.log("swap-after-link-exists: default split paid, cap enforced, flag flipped live");
    }

    /// Circuit 2 for this fork: AmountAtLeast must be served as circuit 2
    /// on our processor. The real chain has held it there since the
    /// 2026-12-02 mainnet tape-out (DEPLOYMENTS.md), so a fork taken after
    /// that date already answers and nothing needs writing; on a fork pinned
    /// before it, this tapes AmountAtLeast out here instead. Nothing is
    /// broadcast either way - any mint and `tapeout` mutate only this
    /// test's local fork state. The tapeout gate burns one ERC-1155 id-0
    /// transistor per NAND (16), so a failed first attempt is followed by a
    /// mint and one retry, exactly as Phase0Fork probes them. Returns the
    /// id, which must be 2 - that is what config.js will be set to.
    function _tapeOutAmountAtLeast() internal returns (uint256 circuitId) {
        ICircuits ci = ICircuits(PROCESSOR);
        bytes memory nl = AmountAtLeast.netlist();

        // Already there? circuitInfo(2) answers only for a circuit that
        // exists, and taping out on top of it would land as circuit 3.
        try ci.circuitInfo(2) returns (uint32, uint32, uint32, uint32) {
            circuitId = 2;
            console.log("fork already serves AmountAtLeast as circuit 2 - no tapeout needed");
        } catch {
            circuitId = _tapeOutFresh();
        }

        assertEq(circuitId, 2, "this processor serves Split3 as circuit 1; AmountAtLeast must land as circuit 2");
        assertEq(keccak256(ci.netlist(circuitId)), keccak256(nl), "circuit 2 must serve the AmountAtLeast netlist");
        (uint32 nIn, uint32 nOut,,) = ci.circuitInfo(circuitId);
        assertEq(uint256(nIn), uint256(AmountAtLeast.N_IN), "10 inputs");
        assertEq(uint256(nOut), uint256(AmountAtLeast.N_OUT), "1 output");
        console.log("AmountAtLeast available on our processor as circuit", circuitId);
        return circuitId;
    }

    /// The path for a fork pinned before the 2026-12-02 tape-out: put
    /// AmountAtLeast on this processor's circuit 2 slot here. Returns the
    /// new id the tapeout reports.
    function _tapeOutFresh() internal returns (uint256 circuitId) {
        ICircuits ci = ICircuits(PROCESSOR);
        uint256 fee = ci.TAPEOUT_FEE();
        bytes memory nl = AmountAtLeast.netlist();
        address minter = makeAddr("minter");
        vm.deal(minter, 1 ether);
        vm.deal(address(this), 1 ether);

        vm.prank(minter);
        try ci.tapeout{value: fee}(nl, AmountAtLeast.N_IN, AmountAtLeast.N_OUT) returns (uint256 id_) {
            circuitId = id_;
        } catch (bytes memory reason) {
            console.log("first tapeout attempt failed - minting the transistors, then retrying:");
            console.logBytes(reason);
            if (!_mintTransistors(minter)) revert("no way to mint the transistors tapeout requires");
            vm.prank(minter);
            try ci.tapeout{value: fee}(nl, AmountAtLeast.N_IN, AmountAtLeast.N_OUT) returns (uint256 id_) {
                circuitId = id_;
            } catch (bytes memory reason2) {
                console.log("tapeout failed after the mint:");
                console.logBytes(reason2);
                revert("tapeout of AmountAtLeast failed on our processor");
            }
        }
        console.log("taped out AmountAtLeast on our processor as circuit", circuitId);
        return circuitId;
    }

    /// Mint `AmountAtLeast.NAND_COUNT` ERC-1155 id-0 transistors to `who`
    /// on this processor's transistors contract. This processor was created
    /// after the fee switch, so its mint takes BEM (flat protocolFee per
    /// call + gates × mintPrice, both read live rather than assumed); the
    /// native-value route that older processors kept is attempted second as
    /// a fallback. Returns false only if BOTH routes revert; the caller
    /// treats that as a hard failure with the revert reasons logged.
    function _mintTransistors(address who) internal returns (bool) {
        ITransistors tr = ITransistors(TRANSISTORS);
        uint256 required = AmountAtLeast.NAND_COUNT;
        (bool okMp, bytes memory retMp) = TRANSISTORS.staticcall(abi.encodeWithSignature("mintPrice()"));
        (bool okPf, bytes memory retPf) = TRANSISTORS.staticcall(abi.encodeWithSignature("protocolFee()"));
        if (!okMp || retMp.length != 32 || !okPf || retPf.length != 32) {
            console.log("mintPrice()/protocolFee() did not answer on this transistors contract");
            return false;
        }
        uint256 mintPrice = abi.decode(retMp, (uint256));
        uint256 protocolFee = abi.decode(retPf, (uint256));
        console.log("mintPrice (BEM units):", mintPrice);
        console.log("protocolFee (BEM units):", protocolFee);

        // Route 1 (RESEARCH §13): no native value, a BEM allowance instead.
        deal(BEM, who, 10_000_000); // 0.1 BEM at 8 decimals - cheatcode money, never real
        vm.startPrank(who);
        IBem(BEM).approve(TRANSISTORS, type(uint256).max);
        try tr.mint(0, required) {
            vm.stopPrank();
            console.log("minted transistors (id 0):", required);
            return true;
        } catch (bytes memory reason) {
            vm.stopPrank();
            console.log("BEM mint failed:");
            console.logBytes(reason);
        }

        // Route 2: native value, the fee style processors kept from before
        // the switch (RESEARCH §18: #30/#333/#340 still take msg.value).
        vm.prank(who);
        try tr.mint{value: protocolFee + required * mintPrice}(0, required) {
            console.log("minted transistors (id 0):", required);
            return true;
        } catch (bytes memory reason) {
            console.log("native mint failed:");
            console.logBytes(reason);
            return false;
        }
    }

    /// Mint, approve and pay in one helper (rule 4: the payer consents to the
    /// exact terms hash read from the link itself).
    function _payTo(Pago p, string memory id, address from, uint256 amount) internal {
        token.mint(from, amount);
        vm.startPrank(from);
        token.approve(address(p), amount);
        p.pay(id, amount, p.termsHash(id));
        vm.stopPrank();
    }

    /// Three seats in 5% steps: recipients with a share must be honest seats.
    function _split(address r0, address r1, address r2, uint8 s0, uint8 s1, uint8 s2) internal pure returns (Pago.Split memory s) {
        s.recipients = [r0, r1, r2];
        s.shares = [s0, s1, s2];
    }

    /// Runtime code returning a constant address: PUSH32 addr, MSTORE at 0,
    /// RETURN the 32 bytes. Ignores calldata, so it answers implementation()
    /// (and anything else) with the same address.
    function _constBeaconCode(address value) internal pure returns (bytes memory) {
        return abi.encodePacked(hex"7f", bytes32(uint256(uint160(value))), hex"60005260206000f3");
    }
}
