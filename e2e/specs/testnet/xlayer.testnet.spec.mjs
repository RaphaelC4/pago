/* @testnet — READ-ONLY live-chain checks for the X Layer / Pago page.
 *
 * Excluded from `smoke` and matched only by the `testnet` project, which
 * nothing in CI triggers: .github/workflows/e2e-testnet.yml runs it through
 * workflow_dispatch alone (see e2e/TESTNET.md).
 *
 * Rules this file obeys, by construction:
 *   - NO mocks: frontend/xlayer.html talks to the public X Layer testnet
 *     JSON-RPC (chain 1952) over `eth_call` — reads only;
 *   - NO wallet is ever connected and no button that leads to a signing
 *     prompt is clicked: creating, approving, paying and claiming stay
 *     human, in a dedicated testnet wallet (e2e/TESTNET.md);
 *   - NO repository secrets are read; nothing here could print one;
 *   - success is asserted on UI state only, and the link ids below are real
 *     invoices from the 2026-12-01 amount-threshold exercise
 *     (docs/DEPLOYMENTS.md) on the current testnet deploy — if one of them
 *     is ever absent the test fails honestly rather than skipping.
 *
 * pUSD is MOCK. Nothing here presents it as a stablecoin, and every assertion
 * that names it names it as MOCK.
 */

import { test, expect } from "@playwright/test";
import { XLAYER } from "../../../frontend/config.js";

/* The 2026-12-01 amount-threshold exercise's leg B, on the current testnet
   deploy: created, paid through the gasless payer path by a third party and
   claimed, settling through the DEFAULT table — 400.00 pUSD is 400 steps,
   one hundred under AmountAtLeast's 500-step threshold, so the circuit
   rejected the rule table and the default paid (claim event
   usedRuleSplit=false; payee received the full 398.000000 post-fee, which is
   what the receipt below shows). Its sibling leg A
   (pago-261201-212835-a) credited exactly 500.00 pUSD — at the threshold, so
   the circuit selected the RULE table [10, 6, 4] — payee 248.750000 plus the
   remaining seats to the rule table's other recipients — and is asserted in
   its own test further down, because the page's receipt now reads which
   table the circuit selected out of the claim event (docs/DEPLOYMENTS.md). */
const CLAIMED_LINK = "pago-261201-212835-b";

test.describe("X Layer testnet read-only", () => {
  test("the page's health check answers from the live X Layer RPC", async ({ page }) => {
    /* Every goto pins ?chainId=1952: mainnet is the app's default network
       since commit 8f09c00, and this file asserts testnet state only. */
    await page.goto("/xlayer.html?chainId=1952");

    /* The landing lives on the site now: a bare visit follows route()'s
       redirect across. The site opens behind a splash that swallows
       pointer events — dismiss it the way a tap does. */
    await expect(page).toHaveURL(/pago-onboarding\.html/);
    await page.evaluate(() => document.getElementById("splash")?.click());

    /* refreshChainInfo() issues two real eth_calls (feeBps + allowlist);
       the dot only turns green if both answered. An outage fails here. */
    await expect(page.locator("#netDot.ok")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#netLabel")).toHaveText("X Layer testnet");
    await expect(page.locator("#panel-home h1")).toContainText("Send a link.");
    await expect(page.locator("#walletLabel")).toHaveText("No wallet");

    /* The old #heroChainNote slot is gone with the redesign. Where the
       page names the token it must name it as MOCK, so ask the create
       form — the same live config the health check just read. */
    await page.goto("/xlayer.html?chainId=1952#create");
    await page.evaluate(() => document.getElementById("splash")?.click());
    await expect(page.locator("#tokenBadge")).toHaveText("MOCK", { timeout: 60_000 });
    await expect(page.locator("#tokenLabel")).toHaveText("pUSD (MOCK)");
  });

  test("a creator's ledger renders from live contract state", async ({ page }) => {
    await page.goto("/xlayer.html?chainId=1952");
    await expect(page).toHaveURL(/pago-onboarding\.html/);
    await page.evaluate(() => document.getElementById("splash")?.click());
    /* The site's tabs are header links carrying data-tab, not the old
       #tab-* buttons. */
    await page.locator('[data-tab="ledger"]').first().click();

    /* Nothing is prefilled: the ledger starts empty until a wallet connects
       or an address is typed. Type the configured payee (config.js
       XLAYER.pago.testnet.payee) and press Load — the read path still needs
       no wallet. */
    await page.locator("#creatorInput").fill(XLAYER.pago.testnet.payee);
    await page.locator("#ledgerLoad").click();

    await expect(page.locator("#ledgerList .row-main").first()).toBeVisible({ timeout: 60_000 });

    const rows = await page.locator("#ledgerList .row-main").count();
    expect(rows, "the payee created links in the 2026-12-01 exercise — an empty ledger means the read failed").toBeGreaterThan(0);

    /* Stats must agree with the rows actually on screen. */
    await expect(page.locator("#statCount")).toHaveText(String(rows));

    /* The 2026-12-01 exercise ended with both links claimed; if none of them
       show, the status mapping or the decoder has drifted from the contract. */
    const pills = await page.locator("#ledgerList .pill").allTextContents();
    expect(pills.some((p) => p === "Claimed"), `expected a Claimed link, saw: ${pills.join(", ")}`).toBe(true);
    expect(pills.every((p) => ["Open", "Paid", "Claimed", "Cancelled", "Expired"].includes(p)))
      .toBe(true);
  });

  test("a real claimed invoice renders its payout from live state", async ({ page }) => {
    await page.goto(`/xlayer.html?chainId=1952#pay/${encodeURIComponent(CLAIMED_LINK)}`);

    /* A settled invoice renders the same card as an open one: the payee
       row, the status pill reading the contract's word for the state, the
       amount block still naming the network, the "for" line still carrying
       the description, and the invoice table underneath. */
    await expect(page.locator("#payCard .pay-result")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#payCard .pill")).toHaveText("Claimed");
    await expect(page.locator("#payCard .pay-net")).toContainText("X Layer testnet");
    await expect(page.locator("#payCard .pay-desc")).toContainText("live test: gasless payer path", {
      timeout: 60_000,
    });

    /* The payout result sits where the pay button was. It does not compute
       anything: it locates the claim block (the RPC caps eth_getLogs at 100
       blocks), reads the LinkClaimed and LegPaid events of that exact
       transaction and prints what they say. The generous timeout is the
       locate-then-read trip, not a slow assertion. */
    await expect(page.locator("#payCard .pay-result")).toContainText("Paid out to the payee", { timeout: 60_000 });
    /* 400.000000 credited, 0.5% fee → 398.000000, straight out of the event. */
    await expect(page.locator("#claimAmount")).toContainText("398.000000 pUSD (MOCK)", { timeout: 60_000 });
    await expect(page.locator("#claimSummary")).toContainText("amounts read from payout events", {
      timeout: 60_000,
    });
    /* Case-insensitive: the row's casing belongs to the UI design, the
       fact being pinned is which table paid. */
    await expect(page.locator("#claimRows")).toContainText(/default table/i, { timeout: 60_000 });

    /* Nothing payable on a settled invoice: no approve, no pay, no claim. */
    await expect(page.locator("#payBtn")).toHaveCount(0);
    await expect(page.locator("#approveBtn")).toHaveCount(0);
    await expect(page.locator("#claimBtn")).toHaveCount(0);
  });

  test("a rule-table claim shows which table the circuit selected", async ({ page }) => {
    /* Leg A of the same run: 500.00 pUSD credited is exactly 500 steps,
       at AmountAtLeast's threshold, so the circuit accepted the rule table
       and the claim paid the rule seats — 248.750000 to the payee, not the
       whole pool. The result must say "rule table" and print the seat the
       chain actually paid. */
    await page.goto(`/xlayer.html?chainId=1952#pay/pago-261201-212835-a`);

    /* Same design as above: the card keeps its status pill and its rows —
       only the figures under them come from the claim's events, and they
       must name the table the circuit picked and what it actually paid. */
    await expect(page.locator("#payCard .pay-result")).toBeVisible({ timeout: 60_000 });
    await expect(page.locator("#payCard .pill")).toHaveText("Claimed");
    await expect(page.locator("#payCard .pay-result")).toContainText("Paid out to the payee", { timeout: 60_000 });
    /* The event's `payout` is the post-fee pool the circuit distributed —
       497.500000 here (500.00 less the 0.5% fee), as 398.000000 was on
       leg B. The rule table's own share for this leg, 248.75 to the payee
       (10 of 20 steps), is one of the legs printed under More details. */
    await expect(page.locator("#claimAmount")).toContainText("497.500000", { timeout: 60_000 });
    await expect(page.locator("#claimRows")).toContainText(/rule table/i, { timeout: 60_000 });
    await expect(page.locator("#claimRows")).toContainText("248.750000", { timeout: 60_000 });
    await expect(page.locator("#claimSummary")).toContainText("2.500000", { timeout: 60_000 });
  });

  test("an unknown id says so instead of inventing an invoice", async ({ page }) => {
    await page.goto("/xlayer.html?chainId=1952#pay/pago-this-id-never-existed");
    await expect(page.locator("#payCard .empty-line")).toContainText("No link with the id", {
      timeout: 60_000,
    });
    await expect(page.locator("#payCard .pay-usd")).toHaveCount(0);
  });
});
