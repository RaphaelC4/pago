/* X Layer / Pago — smoke suite (mocked chain, no wallet, no egress).
 *
 * One module serves both documents: frontend/xlayer.html now owns only the
 * payment card, while the landing, create form and ledger live on
 * frontend/pago-onboarding.html — a bare visit to xlayer.html follows
 * route()'s redirect across, and the first four tests below ride it and
 * assert the site's own copy. Every chain byte either page reads comes
 * from fixtures/xlayer-mocks.mjs, encoded with the same frontend/abi.js
 * the browser uses, so this suite asserts rendering, routing and honest
 * failure without a wallet — and never claims a payment happened. Signing
 * is deliberately unreachable here: there is no window.ethereum, so the
 * create path must fail loudly rather than pretend.
 *
 * Runs under the `smoke` project only (specs/testnet/ is excluded there).
 */

import { test, expect } from "@playwright/test";
import { makeScenario, installMocks } from "../fixtures/mocks.mjs";
import { installXLayerMocks, xlPayUrl, makeXlNosplitLink, PAYEE } from "../fixtures/xlayer-mocks.mjs";

/* installMocks() first (it owns the catch-all), then the X Layer route —
 * Playwright matches the most recently registered route first, so the RPC
 * is answered by the fixture rather than aborted as off-allowlist.
 * `links` swaps the served set for a spec that needs its own invoice.
 *
 * The default path pins ?chainId=1952: mainnet became the public default
 * (commit 8f09c00), but this suite is testnet-shaped throughout — MOCK
 * tokens, "X Layer testnet" copy — and the fixture only answers the
 * testnet RPC host, so an unqualified visit would reach for the unmocked
 * mainnet endpoint and fail every test. siteUrl() carries the query across
 * the redirect, so the pin survives to the site document. */
async function openPago(page, path = "/xlayer.html?chainId=1952", links) {
  const scenario = makeScenario();
  const { errors } = await installMocks(page, scenario);
  const xl = await installXLayerMocks(page, links);
  await page.goto(path);
  /* The site opens behind a ~5 s splash that swallows pointer events;
     close it the way a tap does so the header links are tappable at once.
     (xlayer.html has no splash — the id simply isn't there there.) */
  await page.evaluate(() => document.getElementById("splash")?.click());
  return { errors, scenario, xl };
}

test.describe("X Layer / Pago page", () => {
  test("boots from files alone and reports a healthy chain from the mocked RPC", async ({ page }) => {
    const { errors, scenario, xl } = await openPago(page);

    /* The landing lives on the site now: a bare visit to xlayer.html must
       land there rather than on a document that has no home panel. */
    await expect(page).toHaveURL(/pago-onboarding\.html/);
    await expect(page).toHaveTitle("Pago — Send a link. Get paid on X Layer.");
    await expect(page.locator("#panel-home h1")).toContainText("Send a link.");
    await expect(page.locator("#panel-home h1 .accent")).toContainText("Get paid.");
    /* The redesign's four-stat hero row stands where the old three-step
       list was; it must be exactly four, not a stray markup drift. */
    await expect(page.locator("#panel-home .lp-stat")).toHaveCount(4);

    /* The connection dot is driven by a real eth_call (feeBps + allowlist),
       so a green dot means the mocked chain answered, not that we hoped. */
    await expect(page.locator("#netDot.ok")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator("#netLabel")).toHaveText("X Layer testnet");

    /* No injected wallet in this browser: the header must say so rather
       than showing an address it does not have. */
    await expect(page.locator("#walletLabel")).toHaveText("No wallet");

    /* The footer carries the safety line, and it names the network this
       page is actually on: a testnet boot reads as a demo, and nothing
       there claims an audit. */
    await expect(page.locator(".lp-footer")).toContainText("Demo on X Layer testnet");
    await expect(page.locator(".lp-footer")).toContainText(
      "check the contract address on the explorer before you pay"
    );
    await expect(page.locator(".lp-footer")).not.toContainText("audited");

    /* MOCK labelling itself is asserted on the create form below, where
       the token is named. */

    expect(scenario.unexpected, "the page must not reach beyond the mocked allowlist").toEqual([]);
    expect(errors, "boot must produce no console errors").toEqual([]);
    expect(
      xl.log.filter((m) => m.startsWith("eth_send") || m === "eth_signTypedData_v4"),
      "a read-only boot must never ask for a signature"
    ).toEqual([]);
  });

  test("the payment page's own bar carries the site's two section links", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0001-open"));

    /* This document renders only the payment card, but its bar is the
       site's bar: mark, Create a link, My links, then the network and the
       wallet — the same order and the same lime as pago-onboarding.html. */
    const bar = page.locator(".site-header .header-right");
    await expect(bar.locator('[data-tab="create"]')).toHaveText("Create a link");
    await expect(bar.locator('[data-tab="ledger"]')).toHaveText("My links");
    await expect(page.locator("#payCard .pill")).toHaveText("Open", { timeout: 15_000 });
    await expect(page.locator("#netLabel")).toHaveText("X Layer testnet");
    /* No wallet in this browser, and the label says so — never an address. */
    await expect(page.locator("#walletLabel")).toHaveText("No wallet");

    /* The links lead across to the page that owns the panel: this document
       has no create or ledger panel of its own — and the hop must carry
       the network query, or the site boots on the default mainnet and
       reaches for an RPC the fixture never answers. */
    await bar.locator('[data-tab="ledger"]').click();
    await expect(page).toHaveURL(/pago-onboarding\.html\?chainId=1952#ledger$/);
    await expect(page.locator("#panel-ledger")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("section tabs swap panels and drive the hash", async ({ page }) => {
    const { errors, scenario } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);

    /* The site's tabs are header links carrying data-tab, not the old
       #tab-* buttons the flat app had. */
    await page.locator('[data-tab="create"]').first().click();
    await expect(page.locator("#panel-create")).toBeVisible();
    await expect(page.locator("#panel-home")).toBeHidden();
    await expect(page).toHaveURL(/#create$/);

    await page.locator('[data-tab="ledger"]').first().click();
    await expect(page.locator("#panel-ledger")).toBeVisible();
    await expect(page).toHaveURL(/#ledger$/);

    /* No "home" tab in the header — the brand mark is the way back on
       desktop. Phones carry one in the floating homebar (its own test,
       further down). */
    await page.locator(".brand").click();
    await expect(page.locator("#panel-home")).toBeVisible();

    expect(scenario.unexpected).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("the create form labels the token MOCK and refuses to pretend without a wallet", async ({ page }) => {
    const { errors, xl } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);
    await page.locator('[data-tab="create"]').first().click();

    await expect(page.locator("#tokenLabel")).toHaveText("pUSD (MOCK)");
    await expect(page.locator("#tokenBadge")).toHaveText("MOCK");
    await expect(page.locator("#tokenNote")).toContainText("freely mintable test token");
    /* The note is required, and the label says so in plain words — the
       banned "required by the contract" phrasing must not come back. */
    await expect(page.locator("label[for=description]")).toContainText("required");
    await expect(page.locator("label[for=description]")).not.toContainText("contract");

    /* The create head carries two quiet lines: the finality rule, and the
       circuit state the chain just read — on testnet that must be the label
       config.js requires, never a bare "pinned". */
    const finality = page.locator("#createFinality");
    await expect(finality).toBeVisible();
    await expect(finality).toContainText("Links are final once claimed — there are no refunds.");
    const pin = page.locator("#createPinLine");
    await expect(pin).toBeVisible();
    await expect(pin).toContainText("testnet pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut references.");

    await page.locator("#amount").fill("2.5");
    await page.locator("#description").fill("smoke fixture invoice");
    await page.locator("#createBtn").click();

    /* No window.ethereum exists here, so the page must fail loudly and say
       why — a silent "created" would be a lie the chain never told. */
    await expect(page.locator("#createResult")).toBeVisible();
    await expect(page.locator("#createResult")).toContainText("Connect a wallet to create a link");
    expect(xl.log.filter((m) => m === "eth_sendTransaction")).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("the ledger reads fixtures, counts states and filters without a wallet", async ({ page }) => {
    const { errors, xl } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);
    await page.locator('[data-tab="ledger"]').first().click();

    /* No wallet and no default address: the ledger starts empty and says
       so. The read-only path still works — type an address (the mock's
       payee) and press Load; nothing here can sign. */
    await expect(page.locator("#ledgerList .empty-line")).toContainText("Connect a wallet");
    await page.locator("#creatorInput").fill(PAYEE);
    await page.locator("#ledgerLoad").click();

    await expect(page.locator("#ledgerList .row-main")).toHaveCount(3, { timeout: 15_000 });

    await expect(page.locator("#statCount")).toHaveText("3");
    await expect(page.locator("#statOpen")).toHaveText("1");
    /* One claimed payout of 1.000000 minus the 0.5% fee = 0.995. */
    await expect(page.locator("#statReceived")).toHaveText("0.995");

    await expect(page.locator('#ledgerFilters [data-filter="open"] .f-n')).toHaveText("1");
    await expect(page.locator('#ledgerFilters [data-filter="claimed"] .f-n')).toHaveText("1");

    await page.locator('#ledgerFilters [data-filter="claimed"]').click();
    await expect(page.locator("#ledgerList .row-main")).toHaveCount(1);
    await expect(page.locator("#ledgerList .pill")).toHaveText("Claimed");

    await page.locator('#ledgerFilters [data-filter="all"]').click();
    await expect(page.locator("#ledgerList .row-main")).toHaveCount(3);

    expect(xl.log.every((m) => ["eth_call", "eth_chainId", "net_version"].includes(m) || m === "unknown"))
      .toBe(true);
    expect(errors).toEqual([]);
  });

  test("the activity bell asks for a wallet instead of showing someone's history", async ({ page }) => {
    const { errors } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);

    /* With no wallet and no address typed the popover must ask, not paint
       the configured payee's links — that history read as the visitor's
       own. This is the regression the 2026-11-26 change fixes. */
    await page.locator("#bellBtn").click();
    await expect(page.locator("#actList")).toContainText("Connect a wallet to see recent activity.");
    await expect(page.locator("#actNote")).toHaveText("");
    expect(errors).toEqual([]);
  });

  test("an unpaid invoice renders its amount, fee split and the no-wallet pay state", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0001-open"));

    await expect(page.locator("#payCard .pill")).toHaveText("Open", { timeout: 15_000 });
    await expect(page.locator("#payCard .pay-usd")).toContainText("2.5");
    await expect(page.locator("#payCard .pay-token")).toContainText("pUSD (MOCK)");
    await expect(page.locator("#payCard .pay-token")).toContainText("X Layer testnet");
    await expect(page.locator("#payCard .pay-desc")).toContainText("E2E fixture — unpaid invoice");

    /* The split is computed by the same formula the contract uses. */
    await expect(page.locator("#payCard .pay-items")).toContainText("2.4875"); // payout
    await expect(page.locator("#payCard .pay-items")).toContainText("0.0125"); // fee

    /* No wallet connected → the honest state, not a pay button that would
       fail in the signer. */
    await expect(page.locator("#payConnect")).toBeVisible();
    await expect(page.locator("#payNote")).toContainText("never needed a wallet");

    /* This fixture's rule table splits (10/6/4), so the card keeps the full
       rule block in the open — no "No split" line and no collapsed section. */
    await expect(page.locator("#payCard .pay-nosplit")).toHaveCount(0);
    await expect(page.locator("#payCard .pay-details")).toHaveCount(0);
    await expect(page.locator("#payCard .pay-rule-card")).toBeVisible();

    /* Under the invoice table: the finality rule, then the circuit line the
       chain just read — on testnet that must be the label config.js
       requires, never a bare "pinned". */
    const finality = page.locator("#payFinality");
    await expect(finality).toBeVisible();
    await expect(finality).toContainText("Links are final once claimed — there are no refunds.");
    const pin = page.locator("#payPinLine");
    await expect(pin).toBeVisible();
    await expect(pin).toContainText("testnet pin reference is the MOCK stand-in; mainnet uses the recorded TapeOut references.");
    expect(errors).toEqual([]);
  });

  test("a one-recipient invoice leads with the No split line and keeps its full details", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0004-nosplit"), makeXlNosplitLink());

    await expect(page.locator("#payCard .pill")).toHaveText("Open", { timeout: 15_000 });

    /* The one line a new payer should read, naming the actual destination
       and the actual fee. The redesigned card leads with the nav bar and
       the amount head; this line is still the first thing before any
       invoice detail — above the invoice table, the collapsed details and
       the pay button. */
    const line = page.locator("#payCard .pay-nosplit-line");
    await expect(line).toBeVisible();
    await expect(line).toContainText("No split. The full amount, minus the 0.5% fee, goes to");
    await expect(line).toContainText("0x7fce520d881454ea234d371e1256b75843609b62");
    await expect(page.locator("#payCard .pay-nosplit-sub")).toHaveText(
      "The rule check can't change where this money goes. If the circuit fails at payout time, this same default table pays out — the money never gets stuck."
    );
    /* It leads the details: the invoice table, the collapsed section and
       the pay action all come after it. */
    const leads = await page.evaluate(() => {
      const card = document.querySelector("#payCard");
      const nosplit = card?.querySelector(".pay-nosplit");
      const facts = card?.querySelector(".pay-items");
      const actions = card?.querySelector("#payActions");
      if (!card || !nosplit || !facts || !actions) return false;
      const after = (el) => Boolean(nosplit.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      return after(facts) && after(actions);
    });
    expect(leads).toBe(true);

    /* The detail is one click away, collapsed by default, and still sits
       before the pay button — present, never removed (handoff §7). */
    const details = page.locator("#payCard .pay-details");
    await expect(details).toBeVisible();
    await expect(details).not.toHaveAttribute("open", "");
    await expect(page.locator("#payCard .pay-details .pay-rule-card")).toBeHidden();
    const beforeActions = await page.evaluate(() => {
      const d = document.querySelector("#payCard .pay-details");
      const a = document.querySelector("#payActions");
      return Boolean(d && a && d.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(beforeActions).toBe(true);

    /* Open it: rule table, default table, cap and the fallback sentence are
       all still on the page. */
    await page.locator("#payCard .pay-details summary").click();
    await expect(page.locator("#payCard .pay-details .pay-rule-card")).toBeVisible();
    const rows = page.locator("#payCard .pay-details .pay-rule-row b");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toHaveText("Rule table");
    await expect(rows.nth(1)).toHaveText("Default table");
    await expect(rows.nth(2)).toHaveText("Cap");
    await expect(page.locator("#payCard .pay-details .rule-fallback")).toContainText(
      "If the rule check fails at payout time — or the circuit cannot be reached — this default table applies instead"
    );
    /* Network and MOCK labelling travel with the detail, not instead of it. */
    await expect(page.locator("#payCard .pay-details")).toContainText("X Layer testnet");
    await expect(page.locator("#payCard .pay-details")).toContainText("pUSD (MOCK)");
    expect(errors).toEqual([]);
  });

  test("a claimed invoice shows the payout result and nothing payable", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0003-claimed"));

    /* The card is the card in every state: payee row, status pill (the
       contract's own word for the state), amount, "for" line and the
       invoice table — a settled invoice is the same invoice, only paid. */
    await expect(page.locator("#payCard .pill")).toHaveText("Claimed", { timeout: 15_000 });
    await expect(page.locator("#payCard .pay-usd")).toBeVisible();
    await expect(page.locator("#payCard .pay-desc")).toContainText("E2E fixture — claimed and settled");
    await expect(page.locator("#payCard .pay-items").first()).toContainText("pago-e2e-0003-claimed");

    /* The payout result takes the pay button's place: the success line and
       the stored facts come up at once, then the claim's own events — pool,
       fee and the table that paid — read back from the chain. */
    const result = page.locator("#payCard .pay-result");
    await expect(result).toBeVisible();
    await expect(result).toContainText("Paid out to the payee");
    await expect(page.locator("#claimAmount")).toContainText("0.995", { timeout: 15_000 });
    await expect(page.locator("#claimSummary")).toContainText("amounts read from payout events", {
      timeout: 15_000,
    });
    await expect(page.locator("#claimRows")).toContainText(/default table/i, { timeout: 15_000 });

    /* The legs the claim actually paid sit one click away, collapsed. */
    const legs = page.locator("#claimRows details.pay-details");
    await expect(legs).toBeVisible();
    await expect(legs).not.toHaveAttribute("open", "");
    await expect(legs.locator("img[data-seat-avatar]")).not.toHaveCount(0);

    /* Nothing payable on a settled invoice: no connect, no approve, no pay. */
    await expect(page.locator("#payBtn")).toHaveCount(0);
    await expect(page.locator("#payConnect")).toHaveCount(0);
    await expect(page.locator("#approveBtn")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("an unknown id says so instead of inventing an invoice", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-does-not-exist"));

    await expect(page.locator("#payCard .empty-line")).toContainText("No link with the id", {
      timeout: 15_000,
    });
    await expect(page.locator("#payCard .pay-usd")).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test("a paid invoice offers the claim to anyone, because only the payee can receive it", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0002-paid"));

    await expect(page.locator("#payCard .pill")).toHaveText("Paid", { timeout: 15_000 });
    await expect(page.locator("#claimBtn")).toBeVisible();
    await expect(page.locator("#claimBtn")).toContainText("0.995");
    await expect(page.locator("#payCard .pay-fee")).toContainText("Anyone can press this");
    expect(errors).toEqual([]);
  });
});

/* The bar carries the site's network pill, and the settled card carries a
 * payout result with addresses in it — both are exactly the sort of thing
 * that fits a desktop and spills sideways on a phone, so the pay page gets
 * its own narrow-viewport check rather than inheriting one. */
test.describe("X Layer pay page on a small phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test("the network pill replaces the header links and the card fits with no sideways scroll", async ({ page }) => {
    const { errors } = await openPago(page, xlPayUrl("pago-e2e-0003-claimed"));
    await expect(page.locator("#payCard .pill")).toHaveText("Claimed", { timeout: 15_000 });
    await expect(page.locator("#claimAmount")).toContainText("0.995", { timeout: 15_000 });

    /* Nothing may push the page sideways: not the two header links, not
       the result rows, not the seat addresses in More details. */
    const fits = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
    }));
    expect(fits.scrollW, `scrollWidth ${fits.scrollW} must fit the viewport`).toBeLessThanOrEqual(fits.innerW);

    const card = await page.locator("#payCard").evaluate((el) => ({
      scrollW: el.scrollWidth,
      clientW: el.clientWidth,
    }));
    expect(card.scrollW, "the pay card must not scroll sideways either").toBeLessThanOrEqual(card.clientW + 1);

    /* Below 560px the two section links give way so the network pill can
       stay on the bar — a phone must be able to reach the selector instead
       of hand-editing ?chainId=196. Nothing is lost: the mark leads to the
       site, whose floating tab bar carries all three sections. */
    await expect(page.locator('.header-right > [data-tab="create"]')).toBeHidden();
    await expect(page.locator('.header-right > [data-tab="ledger"]')).toBeHidden();
    await expect(page.locator(".net-pill")).toBeVisible();
    /* Reachable means tappable: the pill has a real box on screen and the
       transparent select laid over it has one too. */
    const pill = await page.locator(".net-pill").boundingBox();
    const select = await page.locator("#networkSelect").boundingBox();
    expect(pill && pill.width > 0 && pill.height > 0, "the net pill must have a tappable box").toBeTruthy();
    expect(select && select.width > 0 && select.height > 0, "the network select must have a tappable box").toBeTruthy();
    expect(errors).toEqual([]);
  });
});

/* The site on a phone: below 760px a second entry point rides the thumb
 * zone — the same three sections as icons, marked with the same aria-current
 * the header links get. Both navs lead to the same panels on purpose. */
test.describe("X Layer site on a small phone", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test("the homebar carries the three sections and swaps panels", async ({ page }) => {
    const { errors } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);

    const bar = page.locator(".tabbar");
    await expect(bar).toBeVisible();
    await expect(bar.locator(".tb")).toHaveCount(3);
    /* The marker starts on the panel the page opens with. */
    await expect(bar.locator('[data-tab="home"]')).toHaveAttribute("aria-current", "page");

    await bar.locator('[data-tab="ledger"]').click();
    await expect(page).toHaveURL(/#ledger$/);
    await expect(page.locator("#panel-ledger")).toBeVisible();
    await expect(page.locator("#panel-home")).toBeHidden();
    await expect(bar.locator('[data-tab="ledger"]')).toHaveAttribute("aria-current", "page");
    expect(errors).toEqual([]);
  });

  /* The landing page hides its two section links below 560px for the same
     reason the pay page does — so the network pill stays tappable. The
     floating bar above carries the sections, so nothing is stranded; this
     pins that a phone can actually open the network menu. */
  test("the network selector stays reachable while the links step out", async ({ page }) => {
    const { errors } = await openPago(page);
    await expect(page).toHaveURL(/pago-onboarding\.html/);

    await expect(page.locator('.header-right > [data-tab="create"]')).toBeHidden();
    await expect(page.locator('.header-right > [data-tab="ledger"]')).toBeHidden();
    await expect(page.locator(".net-pill")).toBeVisible();
    await expect(page.locator("#networkSelect")).toBeVisible();
    const select = await page.locator("#networkSelect").boundingBox();
    expect(select && select.width > 0 && select.height > 0, "the network select must have a tappable box").toBeTruthy();
    expect(errors).toEqual([]);
  });
});
