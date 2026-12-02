# Pago E2E layer

Browser end-to-end tests for the committed `frontend/` — two deliberately
separate halves:

| Layer | Project | Trigger | Network |
|---|---|---|---|
| **PR smoke** | `smoke` | every PR to `master`/`staging`, every push to `staging` (`.github/workflows/e2e-smoke.yml`) | **fully mocked in-process** — no egress beyond `127.0.0.1` |
| **Testnet** | `testnet` | **only** by a human dispatching `.github/workflows/e2e-testnet.yml` (never automatic) | live, **read-only**: X Layer testnet (chain 1952) `eth_call`s |

The plain-Node frontend suites (`frontend/test/*.mjs`) run in `ci.yml`; the
contract suites (`forge test`) run locally — both are documented in the root
README. (The pre-X-Layer Paylink browser specs — homepage, create, pay,
errors, receipt, mobile — live on the `legacy/paylink` branch.)

## Run locally

```powershell
cd e2e
npm install --no-audit --no-fund      # pinned @playwright/test only
npx playwright install chromium        # one-time browser download
npx playwright test --project=smoke    # the deterministic PR layer
```

Useful variations:

```powershell
npx playwright test --project=smoke --grep "xlayer"   # one area
npx playwright test --project=smoke --headed           # watch it
npx playwright test --project=smoke --debug            # step through
```

The config starts a tiny dependency-free static server (`serve.mjs`) for
`frontend/` on `127.0.0.1:4173` — no bundler, no build step, same files the
site ships.

## What the smoke suite covers

**`specs/xlayer.spec.mjs`** — the X Layer / Pago site
(`frontend/pago-onboarding.html` + `frontend/xlayer.html`, one module
serving both documents): boots from static files with the mocked chain
answering `feeBps` + allowlist, the bare `xlayer.html` visit follows the
redirect across to the landing and asserts the site's own copy, tabs drive
the hash, the create form labels the token **pUSD (MOCK)** and fails loudly
at the wallet boundary (no `window.ethereum` exists, so nothing can be
signed), the ledger reads fixtures and filters by state, and the pay card
renders **OPEN / PAID / CLAIMED / unknown-id** — including the fee split
the contract computes (1.000000 → 0.995 / 0.005). Asserts zero console
errors, zero off-allowlist requests and **zero signing requests**.

## How the mocks work (`fixtures/mocks.mjs`)

One catch-all `page.route` per test dispatches by host:

- `127.0.0.1` → continue (the app under test);
- the fixture hosts (legacy mock plumbing shared by the catch-all: chain
  RPC, FX, wallet registry, Worker endpoints, faucet origin) → canned
  fixtures from `fixtures/links.mjs`, fulfilled in-process;
- **anything else** → recorded in `scenario.unexpected` **and aborted**;
  specs assert that list stays empty.

Failure modes are scenario flags (`rpcDown`, `getLinkError`,
`hangWalletManifest`) so error-state tests flip mid-flight and recover —
deterministically, still with no egress.

The X Layer page has a second layer, `fixtures/xlayer-mocks.mjs`. It is
registered **after** the catch-all (Playwright matches the most recently
registered route first) and answers the one host the page talks to — the
testnet JSON-RPC endpoint in `frontend/config.js`, which has no path, so it
is matched by predicate rather than glob. Every byte it returns is encoded
with **the same `frontend/abi.js` the browser uses**, so the mock cannot
drift into a wire format the page would then wrongly accept. It also keeps a
`log` of every JSON-RPC method asked for, which the spec asserts contains no
signing method.

## Safety rules encoded here

- **Wallet security is never bypassed.** No spec connects a wallet or
  reaches a signing prompt. Real wallet approvals are human steps in
  `TESTNET.md`.
- **No secrets exist to leak.** The suite reads no repository secrets,
  prints none, and every request it records is a fixture URL it wrote
  itself. Artifacts (report/traces/screenshots under `e2e/test-results/`,
  already gitignored) contain only that mocked traffic.
- **Nothing here claims a payment happened.** The mocked suite renders
  states; the only payment evidence is the read-only testnet layer reading
  what the chain actually holds.

## Manual setup needed

- **Nothing for the smoke layer** — `npm install` + `npx playwright
  install chromium` is all (CI does the same).
- **For the live testnet layer**: a dedicated testnet-only wallet, testnet
  funds, and the dispatch acknowledgement — full runbook in
  [`TESTNET.md`](./TESTNET.md).

## Known limitations (honest list)

- **No on-chain creation, payment or claim is automated** — by design.
  Those are human, one-approval-at-a-time steps in `TESTNET.md`; faking
  them here would fake a payment.
- The create test stops at the wallet boundary (validation + connect
  guard); the byte-limit note check and the ledger/export/ready-share
  flows are covered by the plain-Node suites, not by the browser.
- One config, Chromium only; no cross-browser matrix.
- The testnet project's live checks depend on public testnet RPC
  availability — a rate-limit or outage fails that dispatch honestly
  rather than being mocked away.
