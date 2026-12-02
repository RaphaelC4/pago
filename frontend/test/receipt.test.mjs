/* Verifiable receipt tests — run with: node frontend/test/receipt.test.mjs
 *
 * The pay card must show a verifiable receipt after every successful
 * payment: amount received, transaction hashes, time, the X Layer
 * sentence, explorer links, and a one-click PDF. These guards cover two
 * layers:
 *
 *   1. the PDF writer (receipt.js) — real PDF 1.4 bytes, exact xref
 *      offsets, ASCII-only output, safe filenames;
 *   2. the card wiring — xlayer.js imports the writer with a cache-bust
 *      version, builds the receipt from the claim transaction's own
 *      events, routes the PDF button through a temporary anchor, and the
 *      stylesheet still defines the receipt furniture.
 *
 * Pure + source-level: no network, no DOM.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { buildReceiptPdf, receiptFilename, RECEIPT_SENTENCE } from "../receipt.js";

let passed = 0;
let failed = 0;
const ok = (cond, label) => {
  if (cond) { passed++; console.log(`  ok  ${label}`); }
  else { failed++; console.log(`FAIL  ${label}`); }
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(root, f), "utf8");
const css = read("styles.css");

/* ════════════════════════ 1. the PDF writer ═══════════════════════ */

const HASH = "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08";
const SAMPLE = [
  { text: "Paylink payment receipt", kind: "title" },
  { text: RECEIPT_SENTENCE, kind: "sub" },
  { kind: "rule" },
  { text: "Amount received: 5 USDC", kind: "row" },
  { text: `Transaction: ${HASH}`, kind: "row" },
  { text: "Verifiable on NEAR:", kind: "head" },
  { text: `https://nearblocks.io/transactions/${HASH}`, kind: "small" },
];
const pdf = buildReceiptPdf(SAMPLE);
const txt = Buffer.from(pdf).toString("latin1");

ok(pdf instanceof Uint8Array && pdf.length > 500, "buildReceiptPdf returns a real byte array");
ok(txt.startsWith("%PDF-1.4"), "file starts with the PDF 1.4 header");
ok(txt.trimEnd().endsWith("%%EOF"), "file ends with %%EOF");
ok(txt.includes(RECEIPT_SENTENCE), "the receipt sentence is printed in the PDF");
ok(txt.includes(HASH), "the transaction hash is printed in the PDF");
ok(txt.includes("Amount received: 5 USDC"), "the amount row is printed");
ok(Array.from(pdf).every((b) => b <= 0x7f), "every byte is printable ASCII (offsets stay exact)");
ok(txt.includes("0.85 G 40 "), "a rule line is drawn as a hairline");

{
  const sx = txt.match(/startxref\n(\d+)\n%%EOF/);
  ok(!!sx, "startxref marker present");
  if (sx) ok(txt.slice(Number(sx[1]), Number(sx[1]) + 4) === "xref", "startxref offset lands exactly on the xref table");
}

{
  const block = txt.slice(txt.indexOf("xref\n"));
  const entries = [...block.matchAll(/^(\d{10}) 00000 n $/gm)];
  ok(entries.length === 6, `xref table lists all six objects (found ${entries.length})`);
  const allHit = entries.every((e, i) => txt.slice(Number(e[1]), Number(e[1]) + 7) === `${i + 1} 0 obj`);
  ok(allHit, "every xref offset points at the start of its own object");
}

{
  /* Non-ASCII folds to "?"; parens and backslashes escape; a runaway token
     wraps instead of running off the page; a runaway page count is clipped. */
  const folded = Buffer.from(buildReceiptPdf([{ text: "naïve → ✓", kind: "body" }])).toString("latin1");
  ok(folded.includes("na?ve ? ?"), "non-ASCII input folds to '?'");
  ok(Array.from(folded).every((c) => c.codePointAt(0) <= 0x7f), "folded file is still pure ASCII");

  const escaped = Buffer.from(buildReceiptPdf([{ text: "Back (slash) \\ and (parens)", kind: "body" }])).toString("latin1");
  ok(escaped.includes("Back \\(slash\\) \\\\ and \\(parens\\)"), "parens and backslashes are PDF-escaped");

  const long = Buffer.from(buildReceiptPdf([{ text: "a".repeat(300), kind: "body" }])).toString("latin1");
  const segs = [...long.matchAll(/\(([^)]*)\) Tj ET/g)].map((m) => m[1]);
  ok(segs.length > 2 && segs.every((s) => s.length <= 96), "a 300-char token is hard-wrapped to the line width");

  const flood = Buffer.from(buildReceiptPdf(Array.from({ length: 100 }, (_, i) => ({ text: `line ${i}`, kind: "body" })))).toString("latin1");
  const drawn = (flood.match(/\) Tj ET/g) || []).length;
  ok(drawn > 0 && drawn < 100 && flood.trimEnd().endsWith("%%EOF"), `a 100-line page clips at the bottom (${drawn} lines), never paginates`);
}

{
  ok(receiptFilename("demo-004") === "paylink-receipt-demo-004.pdf", "filename carries the invoice id");
  ok(receiptFilename("") === "paylink-receipt-payment.pdf", "empty id falls back to 'payment'");
  ok(receiptFilename(null) === "paylink-receipt-payment.pdf", "missing id falls back to 'payment'");
  const nasty = receiptFilename("../../etc/passwd");
  ok(!/[/\\:]/.test(nasty) && nasty.endsWith(".pdf"), "path characters can never escape the download directory");
  ok(receiptFilename("x".repeat(200)).length <= 84, "runaway ids are truncated");
}

/* ═══════════════════ 2. card wiring (source-level) ═══════════════════ */

{
  const xl = read("xlayer.js");
  ok(xl.includes('from "./receipt.js?v='), "xlayer.js imports the receipt module with a cache-bust version");
  ok(!/import\s*\{[^}]*\bRECEIPT_SENTENCE\b[^}]*\}\s*from\s*"\.\/receipt\.js/.test(xl),
    "the NEAR receipt sentence is never imported by the X Layer card");
  ok(xl.includes("claimReceiptLines("), "the receipt is built from the claim transaction's own events");
  ok(xl.includes("buildReceiptPdf(") && xl.includes("receiptFilename("), "the card builds and names the PDF");
  ok(xl.includes("URL.createObjectURL") && xl.includes("a.click()"), "the PDF downloads through a temporary anchor");
  ok(xl.includes("XLAYER_RECEIPT_SENTENCE"), "the card prints the X Layer sentence, not the NEAR one");
}

{
  /* stylesheet: the receipt and its furniture */
  for (const sel of [".pay-receipt{", ".rcpt-rows{", ".rcpt-foot{", ".rcpt-sig{", ".pay-amount{", ".pay-net{", ".pay-or{", ".pill-k{"]) {
    ok(css.includes(sel), `styles.css defines ${sel.slice(0, sel.length - 1)}`);
  }
  ok(css.includes(".pay-receipt a:focus-visible"), "receipt links get a visible focus ring");
  ok(css.includes(".rcpt-foot") && /@media \(max-width:560px\)\{[^}]*\.rcpt-foot/s.test(css), "the receipt foot stacks on phones");
  ok(!css.includes(".pay-success"), "the old success banner styles are gone");
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
