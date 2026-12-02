# Pago testnet E2E — the manual runbook

This is the half of the E2E plan that **must stay human**. Wallet approvals
are the security boundary of the whole product: automating them would mean
bypassing wallet security, which this repository never does. Nothing here is
faked — a step that has not happened has not happened, and the page says so.

CI's part is small and read-only: the `E2E testnet (manual)` workflow
(`.github/workflows/e2e-testnet.yml`) runs `--project=testnet` — the
committed frontend served locally, reading live X Layer testnet (chain 1952)
`eth_call`s from `frontend/xlayer.html`. It never connects a wallet, never
signs, never POSTs a transaction, and has no secret to leak. Everything
below is you.

> The pre-X-Layer Paylink journeys that used to live in this runbook — NEAR
> payment with keeper settlement (Journey A), Tidepool cross-chain deposits
> (Journey B) and creator cancellation through the relayer (Journey C) —
> belong to code that now lives on the `legacy/paylink` branch, and so do
> their steps.

## Before you start (one-time)

1. **A dedicated testnet wallet.** An account used only for this, never an
   account that has held (or will hold) real funds. Testnet keys are
   worthless, which is the point: treat them as disposable but still never
   paste a seed phrase or private key into a terminal, issue, log,
   screenshot or CI artifact.
2. **Fund it.** X Layer testnet gas is OKB (X Layer testnet faucet); the
   pay card offers **Mint 10 pUSD test tokens** while your balance is
   short — pUSD is a freely mintable **MOCK** token with no backing, and
   the page labels it so. Amounts here are test tokens only.
3. **Serve the committed frontend** (the site you deploy may be behind
   this code — test what is in the repo):

   ```powershell
   cd e2e
   node serve.mjs        # http://127.0.0.1:4173
   ```

4. **Optional read-only CI check:** dispatch `E2E testnet (manual)` with
   `acknowledge = testnet-only` and, if you have a link, `link_id = <id>`.
   It only renders/reads; it cannot sign anything.

## Journey — X Layer / Pago (chain 1952)

The Pago payment card at `/xlayer.html`, with the landing, create form and
ledger on `/pago-onboarding.html` — one module serves both documents. Same
rule as everywhere: the approvals happen in your hand.

**One-time setup.**

1. **A dedicated injected wallet** (MetaMask, OKX Wallet…) with an account
   that holds only testnet funds. The page talks straight to
   `window.ethereum`; there is no relayer and no vendored library.
2. **Point it at X Layer testnet**: chain id **1952**, RPC
   `https://testrpc.xlayer.tech`, explorer
   `https://www.oklink.com/xlayer-test`. The page offers to add/switch the
   network itself — approve that prompt, do not add it by hand while a
   signature is pending.
3. **Gas is OKB** (18 decimals, same as mainnet). Get testnet OKB from the
   X Layer testnet faucet; every write needs it, because there is no relayer
   on X Layer — the payer signs and pays for their own transactions.
4. **pUSD is MOCK.** It is a freely mintable test token with no backing. The
   pay card offers **Mint 10 pUSD test tokens** while your balance is short;
   that button calls the token's public `mint` and moves nothing real.

**The journey.**

1. **Create (payee).** `/xlayer.html#create` → connect → amount → note
   (the contract refuses a blank one: 1–280 UTF-8 bytes) → expiry →
   **Create link**. The page first reads the chain for a free id
   (`linkExists`), then asks for **one signature**. The result is
   `#ready/<id>` with the URL, a QR code and the payout split
   (99.5% / 0.5%) computed by the same formula the contract uses.
2. **Share.** Send `…/xlayer.html#pay/<id>` to the payer. Opening it needs
   no wallet: the invoice renders read-only from `getLink`.
3. **Pay (payer, a *different* account).** Connect → the card reads your
   balance and allowance live and offers **Step 1 — approve**, then **Pay**
   — two signatures, because an ERC-20 pull needs an allowance first. Or go
   gasless: **Sign payment authorization** (a free off-chain signature, no
   gas, no approval) then **Submit signed payment** from any account holding
   OKB. The card states exactly what you send, what the payee gets and what
   the fee is *before* you sign. The contract refuses the payee paying their
   own link, and the page says so instead of letting the transaction fail.
4. **Claim (anyone).** Once the card reads **Paid**, the button reads
   *Release … to the payee*. Anyone may press it — the money can only ever
   go to the invoice's creator minus the 0.5% fee. The claimer pays the gas.
   The receipt renders from the claim transaction's own events.
5. **Cancel (creator, while Open).** Offered only to the creator, only
   before payment; it moves no money, because a link never holds any.

**Read-only CI.** `npx playwright test --project=testnet` covers the health
check, a creator's live ledger, a real claimed invoice, a rule-table claim
showing which table the circuit selected, and an unknown id — no wallet, no
signing, nothing but `eth_call`.

## Hard rules (apply to every manual run)

- **Never bypass wallet security** — no scripted approvals, no injected
  keys, no "test mode" that skips a signature. Approvals happen in the
  wallet app, in your hand.
- **Testnet-only runs** — manual runs use chain 1952 only; do not repoint
  anything at mainnet for testing, and never commit `.env`, keys or webhook
  URLs (`.gitignore` already covers them).
- **Never expose secrets** — no seeds, keys, tokens or webhook URLs in
  logs, terminal scrollback, issues, screenshots or uploaded artifacts.
  The workflows read no repository secrets at all.
- **Don't fake it** — if a journey cannot be completed safely, record what
  stopped it and stop. A green checkmark for a payment that did not happen
  is worse than no checkmark.

## What CI covers vs. what stays manual

| Step | Where |
|---|---|
| X Layer page states: MOCK labelling, fee split, wallet boundary, ledger filters, receipt rendering | automated, mocked — `e2e-smoke.yml` on every PR (`specs/xlayer.spec.mjs`) |
| Live chain reachable: health check, live ledger, a real claimed invoice and its rule-table verdict, unknown id | `e2e-testnet.yml`, manual dispatch (`specs/testnet/xlayer.testnet.spec.mjs`) |
| Creating a link (wallet approval) | **manual — journey above, step 1** |
| Paying (one wallet approval, or the gasless signature path) | **manual — journey above, step 3** |
| Claim (Release) + receipt from the claim's events | **manual — journey above, step 4** |
| Creator cancellation (arm → confirm, one wallet approval) | **manual — journey above, step 5** |
| Contract rules behind every step (guards, money paths, both payer paths) | `contracts-evm/test/` (`forge test`, see root README) |
