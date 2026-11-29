# Bug history: two bugs found after launch, and their fixes

Pago's mainnet contract was redeployed twice after the first launch. Both
problems were in Pago's own code, both were found by tests before any user
funds were affected (no link was ever created on the first build), and both
are fixed in the current contract
[`0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0`](https://www.oklink.com/x-layer/evm/address/0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0).
They are kept here in full so nobody has to rediscover them. The short
version is in the [README](../README.md#security-fixes-found-after-launch).

## 1. The gasless selector bug and its fix

The build deployed 2026-11-20 declared the EIP-3009 window arguments as `uint64` (selector `0xd8fde8d5`). Real USD₮0 and USDG use `uint256` (selector `0xcf092995`), so the token hop of every gasless payment reverted (USDG, a diamond, returned `FacetNotFound`, which is how it was caught). The ordinary `pay()` path was never affected.

**The fix is two type keywords** in `IEIP3009`. `payWithAuthorization` (`0x69c1372a`) and `createLink` (`0x6c5b7a11`) keep their selectors, the size stays 15,327 bytes, and the frontend ABI needed no edit.

**Proven on a mainnet fork, not a mock.** `contracts-evm/test/PagoGaslessFork.t.sol` deploys a fresh Pago onto a fork of chain 196 and signs real EIP-3009 authorizations with `vm.sign`. **10/10 passing:** a full settle against live USD₮0 and against live USDG (payer debited exactly, escrowed, `LinkClaimed(key, 995_000, 5_000, false)`, payee 995,000, fee 5,000, escrow back to 0), a direct call showing USDG lacks the old selector, replay / expired / wrong-signer / wrong-nonce / underpayment rejections, and the two third-party-spend proofs below. USDG's `DOMAIN_SEPARATOR` is `0x415f0706e345fcaf25d5be24c4fd7830d0054fc5742c51a0db9319c759bd3743`.

**Deployment steps, all done:**

1. ✅ interface fixed in `contracts-evm/src/Pago.sol`
2. ✅ mock token pinned to the real USD₮0 shape in all three places
3. ✅ fork test passing against live USD₮0
4. ✅ record written
5. ✅ full suite, smoke and testnet green
6. ✅ testnet redeploy and exercise of both payer paths
7. ✅ read-only mainnet preparation (fork rehearsal passed, ~$0.01, predicted codehash `0x684a360f…d598ed`)
8. ✅ mainnet redeploy at `0x2fC4180db7318F4364F6FC559A25359c9F537D3e` (tx `0x37683583…98fe7`, block 76,820,955, ≈ $0.006)
9. ✅ live 0.1 USD₮0 gasless demo (txs `0x9e38d977…f755a`, `0x0cb7a79a…11f6`, `0x8eb3a165…0d45`)
10. ✅ OKLink source verification for `0x2fC4180d…7D3e`; inputs in `contracts-evm/verify-oklink/` (`Pago.*`)
11. ✅ front-run fix deployed as `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` (tx `0x80b8b631…5db1`, block 77,067,066, codehash `0x200025ee…f9c5` equal to the prediction), source verified with `verify-oklink/Pago-receive.*`, frontend redeployed against it ([RESEARCH §26](RESEARCH.md))
12. ✅ live 0.1 USD₮0 gasless demo on the front-run-fix contract (txs `0xbfb33c65…11a3`, `0xff17555c…97b3`, `0x275f6dd9…47ec`, 2026-11-29, [§27](RESEARCH.md))

## 2. The signature front-run and its fix

**The vulnerability.** Before the fix, Pago settled through `transferWithAuthorization`, which both tokens let **any account** submit. An observer of the payer's signature could send it straight to the token ahead of Pago:

1. tokens move payer → Pago (the signature names Pago as recipient),
2. but `payWithAuthorization` never ran, so the link is not credited,
3. and the nonce is burned, so the honest submission reverts.

The payer is debited, the link never becomes `Paid`, and there is no rescue function. On cancelled or expired links it still drained the payer, since the token knows nothing of link status. *"A failed payment costs only gas" was false in exactly this scenario.*

**Found by a failing test first.** `contracts-evm/test/PagoFrontRun.t.sol` signs like the payer, lets an attacker call the token directly, then lets the relayer settle, in all three link states (open, cancelled, expired). Red before the fix:

```
attacker's direct call to transferWithAuthorization: true  <- signature stolen
relayer settlement through Pago:                     false <- nonce burned
payer balance before / after:                        1000000 0
tokens held by Pago:                                 1000000 <- trapped
claim: reverts "link is not paid"
```

**The fix: settle through `receiveWithAuthorization`.** Both tokens implement it and require `msg.sender == to`, so only the recipient (Pago) can submit it. Submitted as a direct receive, it is refused (caller is not the recipient). Submitted as a transfer with the same bytes, it is refused (different typehash, so the recovered signer is not the payer).

Selectors, each from `cast sig`: `receiveWithAuthorization(address,address,uint256,uint256,uint256,bytes32,bytes)` = **`0x88b7ab63`** · transfer form = **`0xcf092995`** · old `uint64` form = **`0xd8fde8d5`** (absent on both tokens) · `payWithAuthorization` = **`0x69c1372a`** (unchanged).

The change touches `IEIP3009` and one call site in `Pago.sol`, the mock (with a selector pin so it can never drift again), and the frontend encoder (`frontend/gasless.js` now signs `ReceiveWithAuthorization`). `gasless.test.mjs` still replays the settled mainnet calldata byte for byte: only the typed-data struct the wallet signs changed.

**Proven against the genuine tokens** (`PagoGaslessFork.t.sol`, fork of chain 196, 10/10):

| Attempt on the payer's observed signature | USD₮0 | USDG |
|---|---|---|
| Attacker submits the receive directly | ❌ `TetherToken: to != msg.sender` | ❌ custom error `0x5454b17d` |
| Attacker submits the same bytes as a transfer | ❌ `TetherToken: invalid signature` | ❌ `InvalidSignature()` (`0x8baa579f`) |
| Honest settle through Pago afterwards | ✅ escrows the amount | ✅ escrows the amount |

Neither refused attempt burns the nonce, so the honest settlement still works. Contract and frontend were deployed together on 2026-11-28. A receive-signed authorization sent to the old `0x2fC4180d…7D3e` would revert at the token, which is why the pair was redeployed rather than patched. The ordinary `pay()` path is unaffected either way.
