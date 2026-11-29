// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test, console} from "forge-std/Test.sol";
import {Pago} from "../src/Pago.sol";

/// The two live reads this test needs from the genuine USD0 proxy.
interface IDomain {
    function DOMAIN_SEPARATOR() external view returns (bytes32);
}

interface IERC20View {
    function balanceOf(address) external view returns (uint256);
}

/// The OLD uint64 form of EIP-3009 - the selector Pago used to emit
/// (0xd8fde8d5). Declared here only so a test can prove the genuine USDG
/// diamond does NOT implement it.
interface IUSDG3009 {
    /// Named exactly as the old interface named it, because the selector is
    /// `keccak("transferWithAuthorization(address,address,uint256,uint64,uint64,bytes32,bytes)")`
    /// = 0xd8fde8d5. Renaming it would test nothing.
    function transferWithAuthorization(
        address from,
        address to,
        uint256 value,
        uint64 validAfter,
        uint64 validBefore,
        bytes32 nonce,
        bytes calldata signature
    ) external;
}

/// `payWithAuthorization` settled end-to-end against the REAL X Layer USD0
/// on a mainnet fork - the test that would have caught the selector bug.
///
/// Pago's `IEIP3009` used to declare `uint64 validAfter, uint64 validBefore`,
/// giving selector 0xd8fde8d5, while the live token implements the `uint256`
/// form, 0xcf092995. The gasless path therefore reverted at the token call
/// against mainnet while every mock-based test passed: the testnet leg routed
/// Pago through pUSD, a mock built with the same uint64 shape, and Phase0Fork
/// called the genuine token directly instead of routing Pago through it.
/// Nothing in the suite ever joined the two.
///
/// This file joins them. Any future change that diverges Pago's interface
/// from a live token's EIP-3009 surface fails here, against the genuine
/// contract, not against a mock that agrees with the mistake.
///
/// The rule table deliberately sums to 23 rather than `SPLIT_STEPS` (20): the
/// solvency check in `_ruleApplies` rejects any table that does not total
/// exactly 100%, so whatever the genuine circuit answers, the DEFAULT table
/// pays and the payout is exact and deterministic.
///
/// Runs against a local fork of chain 196. No transaction is broadcast:
/// every signature comes from `vm.sign` and every balance from `deal`.
contract PagoGaslessForkTest is Test {
    // The genuine X Layer mainnet USD0: an ERC-1967 proxy over a 6-decimal
    // EIP-3009 implementation.
    address constant USDT0 = 0x779Ded0c9e1022225f8E0630b35a9b54bE713736;

    // The genuine X Layer mainnet USDG: a DIAMOND (ERC-2535), also 6 decimals.
    // Included so the fixed interface is proven against both allowlisted
    // tokens, not just the one the demo uses: USDG answers the old uint64
    // selector with FacetNotFound and the fixed one with a real signature
    // check, so it must settle end to end here too.
    address constant USDG = 0x4ae46a509F6b1D9056937BA4500cb143933D2dc8;

    // Recorded references, probed 2026-11-18 (docs/RESEARCH.md section 18).
    // Deliberately literals, exactly as ForkPin pins them: the point is that
    // they were recorded offchain, never read live from the fork.
    address constant PROCESSOR = 0x9de448A1CE9537d24199B3b5355239d73aA6F591;
    address constant BEACON = 0xf70d1ed4f62CF3780157B0b421b7E2F45bD0991C;
    address constant IMPL = 0x977f217887E085D298Cb3819cDAD5A0ee35F29B2;
    bytes32 constant RECORDED_SHELL = 0x57aa306fd0be97087da3534e03398f5ff4efd533b5be4e45a405ce86fa6717d5;
    bytes32 constant RECORDED_IMPL = 0x7a15c353205e5245f40f5f5524542a982a4bb3b9a28476e4f10845163f941b30;

    /// 1.00 USD0 - the demo amount, in the token's 6 decimals.
    uint256 constant AMOUNT = 1_000_000;
    /// No deadline: far enough ahead that the token's `auth expired` check
    /// can never be the reason a case passes or fails by accident.
    uint64 constant NO_DEADLINE = type(uint64).max;

    string constant LINK_ID = "gasless-fork-1";
    /// A second link, denominated in USDG, so the same proof exists for the
    /// other allowlisted token. Separate id: a link is bound to one token.
    string constant USDG_LINK_ID = "gasless-fork-usdg";

    Pago internal pago;
    address internal payee;
    address internal payer;
    uint256 internal payerKey;
    address internal feeAccount;

    function setUp() public {
        vm.createSelectFork(vm.envString("XLAYER_RPC"));

        // A fresh Pago compiled from the FIXED source, deployed against the
        // genuine processor, beacon and implementation, so the two-leg pin -
        // and with it the rule path - is the real one.
        Pago.TokenConfig[] memory configs = new Pago.TokenConfig[](2);
        configs[0] = Pago.TokenConfig({token: USDT0, decimals_: 6, unpinnedCap: 10_000_000_000});
        configs[1] = Pago.TokenConfig({token: USDG, decimals_: 6, unpinnedCap: 10_000_000_000});
        feeAccount = makeAddr("fee account");
        pago = new Pago(configs, feeAccount, PROCESSOR, 1, RECORDED_SHELL, BEACON, IMPL, RECORDED_IMPL);
        assertTrue(pago.evaluatorPinned(), "genuine references must pin on the genuine chain");
        assertTrue(pago.isTokenAllowed(USDT0), "USD0 must be allowlisted");
        assertTrue(pago.isTokenAllowed(USDG), "USDG must be allowlisted");

        payee = makeAddr("payee");
        (payer, payerKey) = makeAddrAndKey("payer");
        deal(USDT0, payer, 100e6); // cheatcode money, never real
        deal(USDG, payer, 100e6); // ditto - USDG is a diamond, deal writes its slot

        // The payee creates the invoice, exactly as in the demo. The default
        // table pays the payee 100%; the rule table sums to 23 so the
        // solvency check always rejects it and the default table pays.
        vm.prank(payee);
        pago.createLink(
            LINK_ID,
            AMOUNT,
            USDT0,
            "mainnet fork: gasless payer path",
            0,
            _split(payee, address(0), address(0), 20, 0, 0),
            _split(payee, makeAddr("rule seat 1"), makeAddr("rule seat 2"), 10, 8, 5)
        );

        // The same invoice shape in USDG, for the second token's proof.
        vm.prank(payee);
        pago.createLink(
            USDG_LINK_ID,
            AMOUNT,
            USDG,
            "mainnet fork: gasless payer path (USDG)",
            0,
            _split(payee, address(0), address(0), 20, 0, 0),
            _split(payee, makeAddr("rule seat 1"), makeAddr("rule seat 2"), 10, 8, 5)
        );
    }

    // ── the six cases ───────────────────────────────────────────────────────

    /// The positive control. The payer holds tokens but ZERO OKB, signs
    /// off-chain, and the payee settles against the genuine USD0. With the
    /// old uint64 interface this reverted at the token call; the fixed
    /// uint256 form must settle, escrow, and then pay out on claim.
    function test_gaslessPaySettlesAgainstRealUSD0() public {
        bytes32 nonce = _boundNonce(LINK_ID);
        bytes32 terms = pago.termsHash(LINK_ID); // read BEFORE vm.prank
        bytes memory sig = _signAuth(USDT0, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);

        uint256 payerBefore = IERC20View(USDT0).balanceOf(payer);

        vm.prank(payee); // the payee submits; the payer sends nothing
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);

        assertEq(
            IERC20View(USDT0).balanceOf(payer), payerBefore - AMOUNT, "payer must be debited exactly the amount"
        );
        assertEq(IERC20View(USDT0).balanceOf(address(pago)), AMOUNT, "Pago must escrow the payment");
        assertEq(payer.balance, 0, "the payer must never have needed gas");

        // Claim: the rule table sums to 23, so the default table pays.
        bytes32 key = pago.linkKeyOf(LINK_ID);
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(key, 995_000, 5_000, false);
        vm.prank(payee);
        pago.claim(LINK_ID);

        assertEq(IERC20View(USDT0).balanceOf(payee), 995_000, "payee receives the 99.5% payout");
        assertEq(IERC20View(USDT0).balanceOf(feeAccount), 5_000, "fee account receives the 0.5% fee");
        assertEq(IERC20View(USDT0).balanceOf(address(pago)), 0, "nothing may remain in escrow");
        console.log("gasless settle against genuine USD0: OK");
    }

    /// The same proof for the OTHER allowlisted token. USDG is a diamond, not
    /// a plain proxy: it answers the old uint64 selector with FacetNotFound,
    /// so a test that only ever settled USD0 would stay green even if the
    /// interface regressed for USDG specifically. This settles end to end
    /// against the genuine diamond - escrow, then payout on claim.
    function test_gaslessPaySettlesAgainstRealUSDG() public {
        bytes32 nonce = _boundNonce(USDG_LINK_ID);
        bytes32 terms = pago.termsHash(USDG_LINK_ID);
        bytes memory sig = _signAuth(USDG, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);

        uint256 payerBefore = IERC20View(USDG).balanceOf(payer);

        vm.prank(payee); // the payee submits; the payer sends nothing
        pago.payWithAuthorization(USDG_LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);

        assertEq(
            IERC20View(USDG).balanceOf(payer), payerBefore - AMOUNT, "payer must be debited exactly the amount"
        );
        assertEq(IERC20View(USDG).balanceOf(address(pago)), AMOUNT, "Pago must escrow the payment");
        assertEq(payer.balance, 0, "the payer must never have needed gas");

        // Claim: the rule table sums to 23, so the default table pays.
        bytes32 key = pago.linkKeyOf(USDG_LINK_ID);
        vm.expectEmit(true, true, true, true);
        emit Pago.LinkClaimed(key, 995_000, 5_000, false);
        vm.prank(payee);
        pago.claim(USDG_LINK_ID);

        assertEq(IERC20View(USDG).balanceOf(payee), 995_000, "payee receives the 99.5% payout");
        assertEq(IERC20View(USDG).balanceOf(feeAccount), 5_000, "fee account receives the 0.5% fee");
        assertEq(IERC20View(USDG).balanceOf(address(pago)), 0, "nothing may remain in escrow");
        console.log("gasless settle against genuine USDG: OK");
    }

    /// USDG's own negative control: the OLD uint64 selector must not exist on
    /// the diamond. This is the exact call the unfixed interface made, and the
    /// reason USDG (not USD0) first exposed the bug.
    function test_usdgRejectsTheOldSelector() public {
        bytes32 nonce = _boundNonce(USDG_LINK_ID);
        bytes memory sig = _signAuth(USDG, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);

        // Pago now sends 0xcf092995 (uint256) and USDG accepts it - so to
        // prove the old selector is absent we call the diamond directly with
        // the uint64 signature it used to expect.
        vm.expectRevert();
        IUSDG3009(USDG).transferWithAuthorization(payer, address(pago), AMOUNT, 0, NO_DEADLINE, nonce, sig);
    }

    /// The same authorization must never settle twice. The link is Paid after
    /// the first submission, so the replay dies on Pago's own status check
    /// before the token ever sees the nonce again.
    function test_replayIsRejected() public {
        bytes32 nonce = _boundNonce(LINK_ID);
        bytes32 terms = pago.termsHash(LINK_ID);
        bytes memory sig = _signAuth(USDT0, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);

        vm.prank(payee);
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);

        vm.prank(payee);
        vm.expectRevert("link is not open");
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);
    }

    /// An authorization past its deadline is refused by the TOKEN itself,
    /// with the genuine Tether reason bubbling up through Pago.
    function test_expiredAuthorizationReverts() public {
        bytes32 nonce = _boundNonce(LINK_ID);
        bytes32 terms = pago.termsHash(LINK_ID);
        uint64 expired = 1; // validBefore already in the past
        bytes memory sig = _signAuth(USDT0, address(pago), AMOUNT, 0, expired, nonce);

        vm.prank(payee);
        vm.expectRevert("TetherToken: auth expired");
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, expired, nonce, sig, terms);
    }

    /// A well-formed signature from a key that is not the payer's. Everything
    /// Pago checks passes; only the token's ecrecover refuses it.
    function test_wrongSignerReverts() public {
        (, uint256 attackerKey) = makeAddrAndKey("attacker");
        bytes32 nonce = _boundNonce(LINK_ID);
        bytes32 terms = pago.termsHash(LINK_ID);
        bytes32 digest = _digestOf(USDT0, payer, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(attackerKey, digest);
        bytes memory sig = abi.encodePacked(r, s, v);

        vm.prank(payee);
        vm.expectRevert("TetherToken: invalid signature");
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);
    }

    /// A nonce that is not bound to (this link, this payer) dies on Pago's
    /// binding check, before the token is called at all.
    function test_wrongNonceReverts() public {
        bytes32 nonce = bytes32(uint256(_boundNonce(LINK_ID)) + 1);
        bytes32 terms = pago.termsHash(LINK_ID);
        bytes memory sig = _signAuth(USDT0, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);

        vm.prank(payee);
        vm.expectRevert("authorization must be bound to this link");
        pago.payWithAuthorization(LINK_ID, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);
    }

    /// Paying less than the invoiced amount dies on Pago's amount check.
    function test_underpaymentReverts() public {
        uint256 short = AMOUNT - 1;
        bytes32 nonce = _boundNonce(LINK_ID);
        bytes32 terms = pago.termsHash(LINK_ID);
        bytes memory sig = _signAuth(USDT0, address(pago), short, 0, NO_DEADLINE, nonce);

        vm.prank(payee);
        vm.expectRevert("payment amount is too small");
        pago.payWithAuthorization(LINK_ID, payer, short, 0, NO_DEADLINE, nonce, sig, terms);
    }

    // ── the front-run fix, against the genuine tokens ─────────────────────

    /// `cast sig "receiveWithAuthorization(address,address,uint256,uint256,uint256,bytes32,bytes)"`
    /// = 0x88b7ab63 - the selector both genuine tokens answer on X Layer
    /// mainnet (each reverts with its own auth error; a genuinely absent
    /// selector reverts empty on USD0 and `FacetNotFound` on USDG).
    bytes4 constant RECEIVE_WITH_AUTHORIZATION_BYTES = 0x88b7ab63;

    /// `cast sig "transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,bytes)"`
    /// = 0xcf092995 - the transfer route an attacker would try instead.
    bytes4 constant TRANSFER_WITH_AUTHORIZATION_BYTES = 0xcf092995;

    /// THE FIX, proven on the real contracts. An observer of the payer's
    /// signature can spend it nowhere but through Pago: the receive is
    /// accepted only from the recipient (Pago), and a receive signature does
    /// not verify under the transfer typehash. Both direct routes into the
    /// token therefore revert on USD0 - the exact grief
    /// test/PagoFrontRun.t.sol reproduces against the mock can no longer
    /// happen here, and the honest settlement afterwards still works because
    /// neither attempt burned the nonce.
    function test_thirdPartyCannotSpendTheSignatureOnUSD0() public {
        _signatureIsUnspendableOutsidePago(USDT0, LINK_ID);
    }

    /// The same proof for the OTHER allowlisted token, USDG (a diamond): the
    /// two selector probes showed it answers receiveWithAuthorization with
    /// its own auth errors and absent selectors with FacetNotFound, but only
    /// a live attempt can show that a third party is refused and the payer's
    /// signature survives for Pago.
    function test_thirdPartyCannotSpendTheSignatureOnUSDG() public {
        _signatureIsUnspendableOutsidePago(USDG, USDG_LINK_ID);
    }

    function _signatureIsUnspendableOutsidePago(address token, string memory linkId) internal {
        bytes32 nonce = _boundNonce(linkId);
        bytes32 terms = pago.termsHash(linkId);
        bytes memory sig = _signAuth(token, address(pago), AMOUNT, 0, NO_DEADLINE, nonce);
        address attacker = makeAddr("attacker");

        // Route 1: the attacker submits the RECEIVE directly to the token,
        // with Pago as the intended recipient - the token must refuse anyone
        // who is not that recipient.
        vm.prank(attacker);
        (bool received, bytes memory receiveRet) = address(token).call(
            abi.encodeWithSelector(RECEIVE_WITH_AUTHORIZATION_BYTES, payer, address(pago), AMOUNT, 0, NO_DEADLINE, nonce, sig)
        );
        console.log("direct receiveWithAuthorization by a third party succeeded:", received);
        console.log("  revert data:", vm.toString(receiveRet));
        assertFalse(received, "nobody but Pago may spend the signature as a receive");

        // Route 2: the attacker submits the same bytes as a TRANSFER - the
        // typehash differs, so the recovered signer is not the payer.
        vm.prank(attacker);
        (bool transferred, bytes memory transferRet) = address(token).call(
            abi.encodeWithSelector(TRANSFER_WITH_AUTHORIZATION_BYTES, payer, address(pago), AMOUNT, 0, NO_DEADLINE, nonce, sig)
        );
        console.log("direct transferWithAuthorization by a third party succeeded:", transferred);
        console.log("  revert data:", vm.toString(transferRet));
        assertFalse(transferred, "a receive signature must not verify as a transfer");

        // Neither attempt burned the nonce: the honest relayer still settles.
        vm.prank(payee);
        pago.payWithAuthorization(linkId, payer, AMOUNT, 0, NO_DEADLINE, nonce, sig, terms);
        assertEq(IERC20View(token).balanceOf(address(pago)), AMOUNT, "the honest settlement must still escrow");
        console.log("signature still settleable through Pago after both refused attempts: OK");
    }

    // ── helpers ─────────────────────────────────────────────────────────────

    /// The EIP-712 digest a genuine token verifies for Pago's settlement:
    /// the `ReceiveWithAuthorization` typehash with uint256
    /// validAfter/validBefore - the shape Phase0Fork proves USD0 verifies for
    /// `receiveWithAuthorization`, and what these settle-through-Pago tests
    /// prove for USDG as well. The transfer typehash is deliberately NOT
    /// used: it is what makes an observed signature unspendable at the token
    /// by anyone but Pago (see `_signatureIsUnspendableOutsidePago`). The
    /// domain separator is read from whichever token the link is
    /// denominated in - USD0 and USDG are different contracts with different
    /// domains.
    function _digestOf(address token, address from, address to, uint256 value, uint256 after_, uint256 before_, bytes32 nonce)
        internal
        view
        returns (bytes32)
    {
        bytes32 structHash = keccak256(
            abi.encode(
                keccak256(
                    "ReceiveWithAuthorization(address from,address to,uint256 value,uint256 validAfter,uint256 validBefore,bytes32 nonce)"
                ),
                from,
                to,
                value,
                after_,
                before_,
                nonce
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", IDomain(token).DOMAIN_SEPARATOR(), structHash));
    }

    /// A 65-byte `r || s || v` authorization from the payer's key - the
    /// packed-bytes form Pago forwards to the token.
    function _signAuth(address token, address to, uint256 value, uint256 after_, uint256 before_, bytes32 nonce)
        internal
        view
        returns (bytes memory)
    {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(payerKey, _digestOf(token, payer, to, value, after_, before_, nonce));
        return abi.encodePacked(r, s, v);
    }

    /// The only nonce Pago will accept for this payer on this link - read
    /// from the contract, never invented.
    function _boundNonce(string memory linkId) internal view returns (bytes32) {
        return bytes32(pago.authorizationNonce(pago.linkKeyOf(linkId), payer));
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
