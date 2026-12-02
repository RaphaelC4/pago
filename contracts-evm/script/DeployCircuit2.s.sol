// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {Pago} from "../src/Pago.sol";
import {IRuleProcessor} from "../src/IRuleProcessor.sol";

interface IERC20Dec {
    function decimals() external view returns (uint8);
}

/// X Layer MAINNET (chain 196): deploy the circuit-2 Pago - the Pago that
/// judges AmountAtLeast (circuit id 2) on the processor that already hosts
/// BOTH taped-out circuits.
///
/// This is the second leg of the `deploy to mainnet circuit 2` approval
/// (docs/MASTER_PROMPT.md). The tape-out leg - BEM mint + `tapeout` - ran
/// on 2026-12-02 and AmountAtLeast now sits on the mainnet processor as
/// circuit 2, next to Split3 as circuit 1. This script deploys ONLY the
/// Pago: one transaction, no mint, no buy, no swap, because the hardware
/// already exists.
///
/// Why this source pairs with circuit id 2: Pago derives the evaluator
/// inputs from the credited amount (steps of AMOUNT_STEP, ten bits,
/// LSB-first) - exactly the packing AmountAtLeast judges. The verdict only
/// ever selects between the two split tables fixed at link creation.
///
/// The references are the same recorded constants the current mainnet Pago
/// carries: this processor's shell codehash, the beacon hardcoded in that
/// shell, the implementation behind it and its codehash. They are re-read
/// and re-checked against the live chain in preflight BEFORE the
/// transaction exists, and `evaluatorPinned()` must answer true from the
/// first block after the deploy or the script reverts - an unpinned Pago is
/// never shipped.
///
/// Signing is never done here: `forge script --account pago-deployer`
/// signs through the Foundry keystore. No private key appears in this
/// file, on the command line, or in `.env`.
///
/// Usage (from contracts-evm/):
///
///   $env:XLAYER_RPC = "https://rpc.xlayer.tech"
///   forge script script/DeployCircuit2.s.sol:DeployCircuit2 `
///     --rpc-url $env:XLAYER_RPC --account pago-deployer --broadcast --slow
contract DeployCircuit2 is Script {
    // ---- X Layer mainnet addresses (chain 196) ----

    /// The processor that hosts both taped-out circuits: created by the
    /// tier-2 run (2026-11-20, Split3 as circuit 1) and given
    /// AmountAtLeast as circuit 2 on 2026-12-02.
    address internal constant PROCESSOR = 0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4;
    address internal constant USD_T0 = 0x779Ded0c9e1022225f8E0630b35a9b54bE713736;
    address internal constant USDG = 0x4ae46a509F6b1D9056937BA4500cb143933D2dc8;

    /// Who receives Pago's 0.5% fee at claim - the same fee account every
    /// mainnet Pago has used (immutable after construction).
    address internal constant FEE_ACCOUNT = 0x7FCe520D881454EA234d371E1256B75843609b62;

    // ---- recorded references (docs/RESEARCH.md section 18; the same
    //      constants Tier2Mainnet.s.sol verified and used) ----

    /// keccak of the 295-byte shell THIS processor serves (its own IPFS
    /// metadata digest differs from official CPU #340's, so it carries its
    /// own shell hash - re-read live in preflight before use).
    bytes32 internal constant RECORDED_NEW_SHELL =
        0x8c799a18cd8e0d5f5f3c0cec4fbc145e2daf79f70c2b131c09d0f380921db545;
    /// The beacon hardcoded in that shell (PUSH32 literal + EIP-1967 slot).
    address internal constant RECORDED_BEACON = 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C;
    /// The circuit implementation that beacon reports.
    address internal constant RECORDED_IMPL = 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2;
    /// keccak of that implementation's code.
    bytes32 internal constant RECORDED_IMPL_HASH =
        0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30;

    // ---- the circuit this Pago judges ----

    uint256 internal constant CIRCUIT_ID = 2;
    /// AmountAtLeast's taped shape on the live processor (read back
    /// 2026-12-02): 10 inputs, 1 output, no state, 16 NAND gates, and a
    /// 112-byte netlist. A different shape would mean the identity this
    /// Pago stores at `createLink` (rule 5) is not the rule we proved.
    uint32 internal constant N_IN = 10;
    uint32 internal constant N_OUT = 1;
    uint32 internal constant N_STATE = 0;
    uint32 internal constant GATE_COUNT = 16;
    uint256 internal constant NETLIST_BYTES = 112;

    /// Unpinned cap per token, base units: 10,000 tokens at 6 decimals -
    /// the same cap every mainnet Pago has carried. It binds only while
    /// `evaluatorPinned()` reads false, which this script requires to be
    /// true from the first block.
    uint256 internal constant UNPINNED_CAP = 10_000 * 1e6;

    /// Gas headroom required in hand before anything is signed. This flow is
    /// ONE transaction of ~3.6M gas; at today's ~0.02 gwei that is under
    /// 0.0001 OKB, so half a milli-OKB is a generous floor, not a quote.
    uint256 internal constant GAS_HEADROOM = 0.0005e18;

    function run() external {
        address deployer = vm.envOr("PAGO_DEPLOYER", msg.sender);

        // PAGO_PROCESSOR_CODEHASH exists for the testnet stand-in only; the
        // references this script hands to Pago are the recorded constants
        // below. A stale override left in the environment must abort the
        // run rather than sit unnoticed beside values it can never
        // legitimately influence (same guard as Tier2Mainnet).
        require(
            vm.envOr("PAGO_PROCESSOR_CODEHASH", bytes32(0)) == bytes32(0),
            "PAGO_PROCESSOR_CODEHASH is set - the testnet override must never reach a mainnet deploy"
        );

        // Read-only phase: nothing here can create a transaction.
        _preflight(deployer);

        vm.startBroadcast();

        Pago.TokenConfig[] memory configs = new Pago.TokenConfig[](2);
        configs[0] = Pago.TokenConfig({token: USD_T0, decimals_: 6, unpinnedCap: UNPINNED_CAP});
        configs[1] = Pago.TokenConfig({token: USDG, decimals_: 6, unpinnedCap: UNPINNED_CAP});

        Pago pago =
            new Pago(configs, FEE_ACCOUNT, PROCESSOR, CIRCUIT_ID, RECORDED_NEW_SHELL, RECORDED_BEACON, RECORDED_IMPL, RECORDED_IMPL_HASH);

        vm.stopBroadcast();

        _logAndAssert(pago);
    }

    // ---------- read-only phase ----------

    /// Abort BEFORE any transaction exists if the chain, the funds, the
    /// circuit or the recorded references are not what this script was
    /// written for.
    function _preflight(address deployer) internal view {
        require(block.chainid == 196, "WRONG CHAIN: this script is X Layer mainnet (196) only");
        console.log("C2|preflight|chainid", block.chainid);
        console.log("C2|preflight|deployer", deployer);
        require(deployer.balance >= GAS_HEADROOM, "deployer holds too little OKB for the single deploy transaction");
        console.log("C2|preflight|okb_balance", deployer.balance);

        // Leg 1: the processor must still serve the recorded shell. The
        // reference is the constant, never this read - a live read would
        // make the constructor's check tautological.
        require(PROCESSOR.codehash == RECORDED_NEW_SHELL, "processor shell codehash != recorded reference");
        console.log("C2|preflight|leg1_shell_ok", true);

        // The circuit must be there, in the exact shape AmountAtLeast was
        // taped out with, and its netlist must be readable - rule 5 reads
        // that identity at every `createLink` and stores it on the link.
        (uint32 nIn, uint32 nOut, uint32 nState, uint32 gates) = IRuleProcessor(PROCESSOR).circuitInfo(CIRCUIT_ID);
        require(nIn == N_IN && nOut == N_OUT && nState == N_STATE && gates == GATE_COUNT, "circuit 2 shape != AmountAtLeast (10,1,0,16)");
        console.log("C2|preflight|circuit_nIn", nIn);
        console.log("C2|preflight|circuit_nOut", nOut);
        console.log("C2|preflight|circuit_nState", nState);
        console.log("C2|preflight|circuit_gates", gates);
        bytes memory nl = IRuleProcessor(PROCESSOR).netlist(CIRCUIT_ID);
        require(nl.length == NETLIST_BYTES, "circuit 2 netlist is not 112 bytes");
        console.log("C2|preflight|netlist_bytes", nl.length);

        // Leg 2: the beacon must still report the recorded implementation,
        // and that code must still hash to the recorded hash.
        (address liveImpl, bytes32 liveHash) = _liveLeg2();
        require(liveImpl == RECORDED_IMPL, "beacon reports an implementation other than the recorded one");
        require(liveHash == RECORDED_IMPL_HASH, "implementation codehash differs from the recorded one");
        console.log("C2|preflight|leg2_ok", vm.toString(liveImpl));

        // Rule 7: our expected decimals vs what the chain says, for BOTH
        // allowlisted tokens. Pago stores the expected value and never asks
        // the token again, so a wrong value here would be permanent.
        require(IERC20Dec(USD_T0).decimals() == 6, "USD0 decimals != 6");
        require(IERC20Dec(USDG).decimals() == 6, "USDG decimals != 6");
        console.log("C2|preflight|decimals_ok", "USD0=6 USDG=6");
    }

    /// Leg 2 as the chain answers it right now: (implementation, its codehash).
    function _liveLeg2() internal view returns (address impl, bytes32 h) {
        (bool ok, bytes memory ret) = RECORDED_BEACON.staticcall(abi.encodeWithSignature("implementation()"));
        require(ok && ret.length == 32, "recorded beacon did not answer implementation()");
        impl = address(uint160(uint256(bytes32(ret))));
        require(impl.code.length > 0, "recorded implementation has no code");
        h = impl.codehash;
    }

    // ---------- post-deploy ----------

    /// Everything printed after the broadcast, in one place, plus the two
    /// assertions the whole deployment exists for: it judges circuit 2, and
    /// rule 6's two-leg check passes from the first block. Everything except
    /// the two accounts is read back from Pago's own public surface.
    function _logAndAssert(Pago pago) internal view {
        console.log("C2|pago|address", address(pago));
        console.log("C2|pago|chainid", block.chainid);
        console.log("C2|pago|deployer", vm.envOr("PAGO_DEPLOYER", address(0)));
        console.log("C2|pago|feeAccount", pago.feeAccount());
        console.log("C2|pago|feeBps", pago.feeBps());
        console.log("C2|pago|processor", pago.processor());
        console.log("C2|pago|circuitId", pago.circuitId());
        console.log("C2|pago|circuitBeacon", pago.circuitBeacon());
        console.log("C2|pago|circuitImpl", pago.circuitImplementation());
        console.log("C2|pago|leg1_reference", vm.toString(pago.expectedProcessorCodehash()));
        console.log("C2|pago|leg2_reference", vm.toString(pago.expectedImplementationCodehash()));
        console.log("C2|pago|evaluatorPinned", pago.evaluatorPinned(), " (live: re-read on every call, not stored)");
        console.log("C2|pago|changeDetector", vm.toString(pago.changeDetector()));
        console.log("C2|pago|cap_USDT0", pago.MAX_LINK_AMOUNT_UNPINNED(USD_T0));
        console.log("C2|pago|cap_USDG", pago.MAX_LINK_AMOUNT_UNPINNED(USDG));
        console.log("C2|pago|(changeDetector is evidence only; rule 6 lets only the live two-leg check report evaluatorPinned)");

        require(pago.circuitId() == CIRCUIT_ID, "deployed Pago does not judge circuit 2");
        // The deployment's whole point: rule 6's two-leg check must pass
        // from the first block, or every link stays capped.
        require(pago.evaluatorPinned(), "evaluatorPinned() is false immediately after deploy - do not ship this");
        console.log("C2|pago|pinned_ok", true);
    }
}
