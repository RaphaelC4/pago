// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {Pago} from "../src/Pago.sol";
import {MockBeacon} from "./mocks/MockBeacon.sol";
import {MockToken} from "./mocks/MockToken.sol";
import {ProcessorStandIn} from "./mocks/ProcessorStandIn.sol";

/// The gasless front-run: an EIP-3009 signature is a bearer instrument until
/// it is spent. When Pago settles through the token's `transferWithAuthorization`,
/// ANY account may take the observed signature straight to the token: the
/// tokens move into Pago, the nonce is burned, Pago's own settlement then
/// reverts on "authorization already used", and the link is never credited.
/// Pago has no rescue function, so the payer's tokens are trapped.
///
/// The same signature also works against a link that can never be credited
/// again - cancelled or expired - because the token knows nothing about link
/// status. There the trap is permanent by construction: no settlement path
/// exists at all.
///
/// Each test therefore reproduces the exact sequence of the loss:
///
///   1. the payer signs, exactly as the frontend builds the signature;
///   2. an attacker submits that signature to the TOKEN, bypassing Pago;
///   3. the honest relayer then calls `payWithAuthorization`.
///
/// and asserts the property that must hold under either outcome: Pago may
/// only ever hold tokens that one of its own links has credited. When the
/// front-run succeeds the escrow assertion fails, printing the loss; the
/// `claim` probe underneath shows why it is unrecoverable.
///
/// The signer mirrors the digest Pago makes the token verify. Against the
/// unfixed contract that was the `TransferWithAuthorization` typehash of
/// `transferWithAuthorization`, and all three scenarios failed exactly as
/// logged above; the fix routes Pago through `receiveWithAuthorization`
/// instead - which both live tokens (USD0, USDG) answer, verified under the
/// `ReceiveWithAuthorization` typehash and accepted only from the recipient -
/// so this helper signs `digestOfReceive` and every scenario passes because
/// the attacker can spend nothing.
contract PagoFrontRunTest is Test {
    /// `cast sig "receiveWithAuthorization(address,address,uint256,uint256,uint256,bytes32,bytes)"`
    /// - the selector the genuine USD0 and USDG both answer on X Layer
    /// mainnet (each reverts with its own auth error, while a genuinely
    /// absent selector reverts empty on USD0 and `FacetNotFound` on USDG).
    /// Poked directly so the mock must implement exactly this shape: a mock
    /// that disagrees with the live tokens breaks here instead of hiding it.
    bytes4 constant RECEIVE_WITH_AUTHORIZATION_BYTES = 0x88b7ab63;

    MockToken internal token;
    Pago internal pago;

    address internal feeAccount;
    address internal alice; // payee / creator
    address internal attacker; // third party who spends the signature at the token
    address internal relayer; // third party who submits the payment through Pago

    uint256 internal constant payerPk = 0x5EED;
    address internal payer;

    uint256 internal constant AMOUNT = 1_000_000; // 1.00 token at 6 decimals

    mapping(string => bytes32) internal terms_;

    function setUp() public {
        token = new MockToken("Mock USD", "mUSD", 6);
        feeAccount = makeAddr("feeAccount");
        alice = makeAddr("alice");
        attacker = makeAddr("attacker");
        relayer = makeAddr("relayer");
        payer = vm.addr(payerPk);

        // Same pinned deployment shape as Pago.t.sol: the stand-in processor
        // with its own codehash, so the constructor starts pinned.
        ProcessorStandIn standIn = new ProcessorStandIn();
        MockBeacon standInBeacon = new MockBeacon(address(standIn));
        Pago.TokenConfig[] memory configs = new Pago.TokenConfig[](1);
        configs[0] = Pago.TokenConfig({token: address(token), decimals_: 6, unpinnedCap: 10_000_000_000});
        pago = new Pago(
            configs, feeAccount, address(standIn), 2, address(standIn).codehash, address(standInBeacon), address(standIn), address(standIn).codehash
        );

        // The payer holds tokens and approves NOTHING: the gasless path never
        // needs an allowance, so a moving balance here is unambiguous loss.
        token.mint(payer, AMOUNT);
    }

    // ══ the three losses ═════════════════════════════════════════════════

    /// An OPEN link, front-run before the relayer submits: the payer's tokens
    /// end up in Pago with the link still `Open` - the classic trap.
    function test_signatureFrontRunCannotTrapPayerTokens() public {
        _create("front-run-open", 0);
        _frontRun("front-run-open");
    }

    /// A CANCELLED link: the token does not know about cancellation, so the
    /// same signature still moves tokens in - and a cancelled link can never
    /// be credited, so nothing will ever pay them out.
    function test_frontRunOnCancelledLinkCannotTrapPayerTokens() public {
        _create("front-run-cancelled", 0);
        vm.prank(alice);
        pago.cancelLink("front-run-cancelled");
        _frontRun("front-run-cancelled");
    }

    /// An EXPIRED link: expiry is derived on read and irreversible, so again
    /// the tokens can be forced in with no settlement path ever opening.
    function test_frontRunOnExpiredLinkCannotTrapPayerTokens() public {
        _create("front-run-expired", uint64(pago.nowMs() + 5_000));
        vm.warp(uint256(pago.nowMs() / 1000) + 6);
        _frontRun("front-run-expired");
    }

    /// The mock's receive must hash to the very selector the live tokens
    /// answer. Without this pin the attack vector above could poke a function
    /// the mock does not have, revert for the wrong reason and pass anyway -
    /// the exact hiding place the old `uint64` selector bug lived in.
    function test_mockReceiveSelectorMatchesTheLiveTokens() public pure {
        assertTrue(
            MockToken.receiveWithAuthorization.selector == RECEIVE_WITH_AUTHORIZATION_BYTES,
            "mock receiveWithAuthorization drifted from the live tokens' 0x88b7ab63"
        );
        assertTrue(
            MockToken.transferWithAuthorization.selector == 0xcf092995,
            "mock transferWithAuthorization drifted from the live tokens' 0xcf092995"
        );
    }

    // ══ the shared scenario ══════════════════════════════════════════════

    /// Sign → attacker spends the signature at the token → relayer settles
    /// through Pago → assert the escrow invariant that must hold either way.
    function _frontRun(string memory id) internal {
        bytes32 nonce = _nonce(id);
        bytes memory sig = _sign(payerPk, payer, AMOUNT, 0, type(uint64).max, nonce);
        uint256 payerBefore = token.balanceOf(payer);

        _attackerSpendsAtTheToken(nonce, sig);
        bool settled = _relayerSettles(id, nonce, sig);

        console.log("relayer settlement through Pago:                    ", settled);
        console.log("payer balance before / after:                       ", payerBefore, token.balanceOf(payer));
        console.log("tokens held by Pago:                               ", token.balanceOf(address(pago)));

        // If tokens are trapped, show they are unreachable before the
        // assertions fail: the link is not Paid, so `claim` refuses, and Pago
        // exposes no other function that moves its balance out.
        if (!settled && token.balanceOf(address(pago)) > 0) {
            vm.expectRevert("link is not paid");
            pago.claim(id);
            console.log("claim cannot free them: link is not paid, and Pago has no rescue function");
        }

        // THE PROPERTY: Pago's balance must equal what its links credit.
        // Unsettled => Pago must be empty. Settled => exactly the escrowed
        // amount, against a Paid link `claim` will release to the recipients.
        uint256 expectedEscrow = settled ? AMOUNT : 0;
        assertEq(
            token.balanceOf(address(pago)),
            expectedEscrow,
            "FRONT-RUN: payer tokens sit in Pago with no link credited - there is no rescue function"
        );
        // The payer is debited only when the link was credited.
        assertEq(token.balanceOf(payer), settled ? payerBefore - AMOUNT : payerBefore, "payer debited without the link being credited");
        // And the stored status must agree with the money.
        (, Pago.Link memory link) = pago.getLink(id);
        assertTrue((link.status == Pago.Status.Paid) == settled, "link status disagrees with the escrow");
    }

    /// Step 2: the attacker bypasses Pago and calls the token directly. Both
    /// spending routes are attempted - the transfer form Pago used to route
    /// through, and the receive form the fix routes through - with the
    /// recipient deliberately set to Pago, which is where the grief lands the
    /// tokens.
    function _attackerSpendsAtTheToken(bytes32 nonce, bytes memory sig) internal {
        vm.startPrank(attacker);
        (bool viaTransfer,) = address(token).call(
            abi.encodeWithSelector(
                MockToken.transferWithAuthorization.selector, payer, address(pago), AMOUNT, 0, type(uint64).max, nonce, sig
            )
        );
        (bool viaReceive,) =
            address(token).call(abi.encodeWithSelector(RECEIVE_WITH_AUTHORIZATION_BYTES, payer, address(pago), AMOUNT, 0, type(uint64).max, nonce, sig));
        vm.stopPrank();

        console.log("attacker's direct call to transferWithAuthorization:", viaTransfer);
        console.log("attacker's direct call to receiveWithAuthorization: ", viaReceive);
    }

    /// Step 3: the honest relayer does exactly what the frontend does.
    function _relayerSettles(string memory id, bytes32 nonce, bytes memory sig) internal returns (bool) {
        vm.prank(relayer);
        try pago.payWithAuthorization(id, payer, AMOUNT, 0, type(uint64).max, nonce, sig, terms_[id]) {
            return true;
        } catch {
            return false;
        }
    }

    // ══ internals ════════════════════════════════════════════════════════

    function _create(string memory id, uint64 expiresAt) internal {
        vm.prank(alice);
        pago.createLink(id, AMOUNT, address(token), "front-run scenario", expiresAt, _defaultSplit(), _ruleSplit());
        terms_[id] = pago.termsHash(id);
    }

    function _defaultSplit() internal view returns (Pago.Split memory s) {
        s.recipients = [alice, address(0), address(0)];
        s.shares = [uint8(20), 0, 0];
    }

    function _ruleSplit() internal view returns (Pago.Split memory s) {
        s.recipients = [alice, payer, relayer];
        s.shares = [uint8(10), 6, 4];
    }

    function _nonce(string memory id) internal view returns (bytes32) {
        return bytes32(pago.authorizationNonce(pago.linkKeyOf(id), payer));
    }

    /// The exact digest the token verifies for Pago's settlement call - the
    /// mirror of `IEIP3009` in Pago.sol. Signing anything else here would
    /// test the signature rather than the front-run.
    function _sign(uint256 pk, address from, uint256 value, uint64 validAfter, uint64 validBefore, bytes32 nonce) internal view returns (bytes memory) {
        bytes32 digest = token.digestOfReceive(from, address(pago), value, validAfter, validBefore, nonce);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }
}
