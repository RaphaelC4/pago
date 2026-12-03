# Demo video — shot list, narration, and the wallet take

Target: **≤3:00**, the first artifact judges watch. Same spine the README
rewrite will use: **demand → problem → Pago → X Layer/TapeOut → impact →
business model → close.**

Honesty rules (they apply to the video exactly as they apply to the README):

- every product frame is the live site answering real `eth_call`s —
  recorded by `e2e/record-demo.mjs`, no mocks, no simulated clicks;
- signatures happen in the operator's wallet, on camera, in the browser —
  never scripted, never skipped;
- if a chain read fails, the shot is re-taken — nothing is edited around
  a state the chain did not report.

## Assets

| Asset | Source | State |
|---|---|---|
| 9 title cards (`c0-open` … `c7-end` + `c4b-circuit2`) | `e2e/video/cards/*.png` | recorded by `node record-demo.mjs` |
| 7 product clips (`01-landing` … `07-tapeout`) | `e2e/video/clips/*.webm` | recorded by `node record-demo.mjs` |
| `10-c2claim` — live OKLink read of the circuit-2 claim tx | `e2e/video/clips/10-c2claim.webm` | recorded by `node record-oklink.mjs` (from `e2e/video/`, headed + evidence-gated) |
| Wallet take (create → gasless sign → submit → claim) | Game Bar, your browser | **yours — runbook below** |
| Voiceover | script in this file | your voice, or free TTS |

**Published:** the final cut is live (unlisted) at
**https://youtu.be/rrMcJJy0RnA** — *Pago — one URL to get paid in stablecoins
on X Layer/TapeOut* (2:58). Linked from `README.md`'s *Try it* line and the judges
map; also the video to attach to the Google Form below.

Re-record anything with `node record-demo.mjs --only <name>` (from `e2e/`).
Clips that waited on the chain carry a `.marker.json` (`evidenceSec`) —
the edit cuts to that point so dead air never reaches the judges. The
marker clock starts when the claim-card wait begins, **~2-4s into the
clip** (after boot + health), so treat `evidenceSec` as a ballpark and
frame-check the exact moment the payout rows fill before cutting
(`ffmpeg -i clip.webm -ss T -frames:v 1` — output-side `-ss`, the
input-side form seeks to the wrong keyframe on Playwright's VP9).

## The timed script (~2:58)

Times are for the final cut; lock them with `ffprobe` after stitching.

| # | Visual | Narration |
|---|---|---|
| 0:00–0:07 | `c0-open` → `01-landing` (splash plays out, hero) | This is Pago — a payment request that's just a URL. But first, why it deserves to exist. |
| 0:07–0:29 | `c1-demand` → `c2-problem` | Money already moves in chat. Freelancers, renters, sellers — everyone gets asked "can you send me a link?", and then the other side is told to sign up for something, enter a card, and wait days. Today's payment links pull **both** sides into an account, hold the funds, and can reverse them. Cross-border, it gets worse: fees, chargebacks, a waiting game. |
| 0:29–0:54 | `c3-pago` → `02-create` → `03-share` | Pago collapses that to one link. You state the amount, the note, and an optional split — the form refuses to proceed until the shares total exactly one hundred percent. One signed transaction puts it on chain. The link holds no money, and there's no new account to create — your wallet already is one. Share it: they open the URL, read the invoice straight from contract state, and pay from their wallet. |
| 0:54–1:18 | `04-pay-testnet` (rule-table receipt) | When it settles, the receipt doesn't come from our servers — it comes from the claim transaction's own events. This invoice settled **through the rule table**: the circuit checked the split, the payout pool was 0.995 after the flat half-percent fee, and each seat was paid exactly what the table said — 0.4975 to the payee, the rest to the other seats. Anyone can download the PDF or re-read the events themselves. |
| 1:18–1:41 | `09-gasless` → `c4-ecosystem` → `05-pay-mainnet` | That check is why Pago belongs on X Layer. The split logic is a TapeOut-verified circuit — netlist hash, allowlisted processor, circuit id — pinned on mainnet and printed on every open invoice. And the settlement chain is X Layer itself: this is a real 0.1 USD₮0 payment, claimed on mainnet, its fee and payout read back from its own events. |
| 1:41–1:59 | `c4b-circuit2` → `10-c2claim` (live OKLink claim) | On December 2, a second circuit joined the mainnet processor. Here's a live claim: a tenth of a dollar, zero steps. The circuit refused, the default table paid — neither rule seat got a unit. The verdict alone decided who got paid. |
| 1:59–2:18 | **your wallet take** | In your own wallet: one signature creates the link. The payer then signs an authorization **off-chain** — no transaction, no gas for the signature — and anyone may submit it. The contract refuses a payee paying their own invoice; once it reads Paid, anyone can release the funds, and they can only ever go to the payee minus the fee. |
| 2:18–2:35 | `c5-impact` → `06-ledger` | What that means for real people: money arrives in minutes instead of banking days, no custodian can freeze it, no admin key can move it, and every payout is re-readable from chain state. The ledger starts empty — your wallet, your address, your history. Nothing pre-filled, nothing inferred. |
| 2:35–2:58 | `c6-model` → `c7-end` | The business model is one number: half a percent, taken only when money moves. Free to create, free to open, free to read. Next: an external audit, more verified circuits — caps and multi-token splits — and merchant embeds so a seller can drop a link anywhere. Try it — pago-nu.vercel.app. Pago, on X Layer, for TapeOut. |

> vo3 gained the "wallet already is the account" line, vo8 gained the
> **future plans** beat (form question 3), and vo5b — the Dec 2 circuit-2
> beat — was spliced in on 2026-12-02. The times above are the locked
> concat times: total **178.07s (2:58)**, inside the ≤3:00 gate.

### Locked values (verified 2026-11-26; VO + segments re-cut 2026-12-02)

- **Chrome crop** — only `08-wallet.mp4` / `09-gasless.mp4` are full-desktop
  captures; 01–07 are clean viewport. Verified against popup-button frames
  (`frames/chrome/lock-crops.png`):
  - `08`: `crop=1920:946:0:60` (tab strip ends y60, taskbar starts y1006;
    OKX create-confirm Cancel/Confirm y903–966 stays inside)
  - `09`: `crop=1920:852:0:95` (tab strip ends y95, taskbar starts y947;
    OKX sign/submit Cancel/Confirm y875–928 stays inside)
  - the `pago-nu.vercel.app` address bar remains visible in both — keep it
    (judges see the hosted URL).
- **Fill pins** (frame-checked at 0.2s, `frames/fill/fine-*.png`):
  - `04-pay-testnet`: payout rows fill at **21.9s** → segment `[11.5 … 35.96]`
  - `05-pay-mainnet`: payout rows fill at **23.3s** → segment `[22.3 … 36.2]`
  - both still show "Reading payout…" 0.2s earlier — the trim keeps ~10s of
    honest claim wait before the fill lands under narration.
- **VO regenerated** (en-US-GuyNeural): vo1 7.27 · vo2 21.55 · vo3 24.86 ·
  vo4 24.29 · vo5 22.94 · **vo5b 16.63** · vo6 19.06 · vo7 17.33 ·
  vo8 23.02 → **sum 176.95s**; with card holds/padding = 178.07s (2:58),
  ≤180s gate kept.
- **Subtitles**: sentence-level cues, one `.ass` per beat offset from the
  real concat timeline, proportional within-beat timing, burned with libass
  in the final encode (judges watch muted).

### Final segment picks (locked 2026-11-27; vo5b added 2026-12-02)

Source of truth: `e2e/video/renders/timeline.json` (feeds `build-demo.py`).
Every `in`/`out` was frame-checked; each beat's segment total ≥ its mp3
duration, so no VO ever runs past its own beat.

| Beat | Segments (source time) | Why |
|---|---|---|
| vo1 | `c0-open` 2.0 · `01` [12.0 … 17.30] | hero fully rendered 12–18s; splash/blank excluded |
| vo2 | `c1-demand` 11.9 · `c2-problem` 9.66 | card copy mirrors the narration word for word |
| vo3 | `c3-pago` 2.0 · `02` [21.14 … 37.6] · `03` [8.55 … 14.96] | 02 fills amount → note → split → **Create link**; 03's QR card is up from 9s |
| vo4 | `04` [11.5 … 35.96] | fill at 21.9 lands on "each seat was paid…"; PDF button under s5 |
| vo5 | `09` [137 … 146.477] · `c4-ecosystem` 3.52 · `05` [22.3 … 32.27] | cuts land on cue boundaries 87.71 / 91.23 — testnet invoice plays only under "TapeOut-verified circuit", the card (whose body *is* the netlist claim) under "pinned on mainnet", 05 under "every settlement carries its circuit"; 05 shows the mainnet settle |
| vo5b | `c4b-circuit2` 7.4 · `10` [30.0 … 32.8] · `10` [36.2 … 43.4] | added 2026-12-02: card states the two fixed tables and zero rule-seat units, then the live OKLink claim — static overview, then the `LinkClaimed(payout 99500, fee 500, usedRuleSplit false)` logs; skeleton (33–35.5) and footer (25.5–29.5, 44+) windows cut via luminance/edge stats |
| vo6 | `09` [70 … 73.05] · [183 … 189.783] · [219 … 225.12] · [227 … 230.13] | cuts land on cue boundaries 104.17 / 111.05 / 117.17 — create **Sign** button (fee on create contrasts the gasless payer sign) → auth popup *"it costs nothing"* then **"Sign off-chain — no transaction was sent"** under "no gas for the signature" → **Release** + "Payment sent" toast → **Paid** badge + receipt `4.975 / 0.025` |
| vo7 | `c5-impact` 6.64 · `06` [21 … 25.54] · `06` [6 … 12.16] | filled ledger on "re-readable from chain state", then the **empty** ledger on "starts empty / nothing pre-filled" |
| vo8 | `c6-model` 18.8 · `c7-end` 4.22 | cut lands on "Try it — pago-nu.vercel.app" |

- **Total video span 178.07s (2:58)** — inside the ≤180s gate with ~1.9s of
  margin. VO sum 176.95s, so beats run near-continuously (card holds are the
  visual breath, not dead air).
- **`07-tapeout` and `08-wallet` are not in the cut.** 07 is a create-form
  reload (no TapeOut/rule-card content) and 09 supersedes the 08 take.
- **The rule card is in no footage.** Verified absent at `04@5`, `05@5`,
  `07@12–15`, and `09` @110–124 / @120–169 — for one-recipient links it sits
  inside the collapsed `Payment details` `<details>`, and 04/05 are already
  settled before the page paints. vo5 therefore rides on `c4-ecosystem` (its
  body text is the claim) plus 09's open-invoice netlist line.
- **Avoided windows:** `09@150` (Game Bar HUD), `09@210–216` (submit popup
  showing a fee), `09@233+` (release popup), `06@13–14` (Recent-accounts
  dropdown — would contradict "nothing pre-filled"; closed again by 15s).

## Your wallet take (~5 minutes, one sitting)

**Precondition:** `docs/FRONTEND-HANDOFF.md:207` — *Journey D must pass
before the demo video.* Run it first, off camera (`e2e/TESTNET.md`,
"Journey D"): create → approve + pay → claim → cancel. That pass also
proves the flow before you record it.

**Setup**

- Dedicated testnet wallet, chain **1952** (the page offers the switch),
  some testnet **OKB** for gas, `pUSD` is MOCK — the pay card mints it
  while your balance is short.
- **Two accounts**: `A` = payee (the wallet that creates), `B` = payer
  (the contract refuses the payee paying their own link).
- Recording: `Win+Alt+R` starts/stops Xbox Game Bar capture (check
  1080p in `Win+G` → Settings → Capturing first). Chrome maximized,
  100% zoom.

**The take** (total ≈ 4–5 min of footage; the edit keeps ~30s)

1. `https://pago-nu.vercel.app/#create` — **start recording.**
2. Connect wallet (**account A**) → approve the network switch if asked.
3. Amount `5`, note `Video demo — Pago`, expiry as-is → **Create link** →
   one signature. Share card appears — hold 3s (QR, payout split).
4. Copy the link. Switch the wallet to **account B**.
5. Open the copied `…#pay/<id>` in the same tab — reads **with no wallet
   connected** first (hold 2s: invoice renders read-only), then Connect.
6. If the balance is short, press **Mint 10 pUSD test tokens**.
7. **TapeOut shot — hold 4s:** scroll the Open card slowly past the rule
   card: *Rule · netlist hash · processor · Split3 circuit · Cap ·
   fallback*. This is the shot the claimed receipts cannot show (the rule
   card renders on Open invoices only).
8. **Gasless:** press **Sign payment authorization** → the wallet shows an
   EIP-712 signature request (sign it — no transaction, no gas) → the card
   now offers **Submit signed payment** → press it → one transaction → the
   card flips to **Paid**.
9. Press **Release … to the payee** (anyone may — B pressing it *is* the
   point) → the payout result fills from the claim events → hold the
   receipt + **Download PDF receipt** 3s.
10. **Stop recording** (`Win+Alt+R`).

Drop the resulting `.mp4` in `e2e/video/clips/` as `08-wallet.mp4`.

## Stitch (after the take)

```powershell
# from e2e/ — normalize each clip (trim 04/05: marker evidenceSec + ~3s
# of video-time is the fill; frame-check first), concat, check ≤ 3:00
ffmpeg -i video/clips/04-pay-testnet.webm -ss <fill-frame - 1> -c:v libx264 -crf 18 -pix_fmt yuv420p video/renders/04.mp4
# …same for the other clips… then:
ffmpeg -f concat -safe 0 -i video/renders/list.txt -c copy video/renders/pago-demo.mp4
ffprobe video/renders/pago-demo.mp4   # duration must read ≤ 00:03:00
```

Cards enter the concat as stills held for their narration beats
(`-loop 1 -t 2.5 -i c1-demand.png`). Voiceover is laid over the whole
timeline; captions optional but recommended (judges watch muted).

## After the run

1. ✅ Done — README's gasless browser click-through is no longer *pending*:
   it carries the three mainnet hashes (create `0xf13b6e11…7081d`, relay
   submit `0xda916130…fd51d`, claim `0xa96fbfa3…313911`), matched to what was
   seen.
2. Google Form: access link, target users/GTM/revenue answers (drafted),
   processor `0xDd6BB6fbda8ee867EF838bbE56ebA7d1EcC2c2f4`, circuit IDs `1`
   and `2` (the video now shows both — the Dec 2 mainnet claim ran on
   circuit 2), video attached — before **Dec 7 2026 23:59 UTC**.

   Paste-ready for any free-text field. Participant names below are
   initials — restore real names only with their consent — and chat
   quotes are marked as quoted from a private chat:

   > The circuit's verdict is verified on X Layer mainnet hardware for all
   > inputs via on-chain reads. The Split3 payout change is demonstrated
   > with real mainnet funds — `pago-261203-splitdemo01`'s rule table paid
   > two different wallets (`usedRuleSplit=true`) — alongside the testnet
   > and fork cases. AmountAtLeast's funded accept path needs ≥500 USD₮0,
   > which was beyond a student budget (its reject path ran with real
   > funds).

   First external transaction (2026-12-03), for any user-value field:

   > Invoice `pago-261203-131956-va` ("Design Reconstruction Payment", 0.1
   > USD₮0) was created by a freelancer (A.) and paid by her client
   > (C.) on X Layer mainnet — created → paid → claimed in under
   > five minutes, the claim 12 seconds after payment, all read back from
   > chain: https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-131956-va
   > Receiver's feedback (quoted from a private chat): "I got the receipt immediately after the payment.
   > It was clear and it showed the amount and the transaction reference… I
   > would [use it again]. The receipt gave me proof to send to my customer."
   > Requested next: a direct off-ramp inside the app — today the app links
   > third-party routes only (Pago does not provide an off-ramp). The
   > author onboarded no payer: this payer was put in front of Pago by
   > the creator, and both invoices are 0.1 USD₮0 tests in one personal
   > network.

   First user-to-user referral (same day), for any demand/GTM field:

   > The first payer then referred a friend — the author was not in the
   > loop: no link, no message — and that friend's own invoice
   > `pago-261203-164234-nj` ("Payment for the Mr.Ben
   > Design", 0.1 USD₮0) on X Layer mainnet, paid → claimed 12 seconds
   > apart, read back from chain:
   > https://pago-nu.vercel.app/xlayer.html#pay/pago-261203-164234-nj
   > Referrer, quoted from a private chat (name initialled): "[A.] refer
   > me before… I wan refer you make you test Pago." Referred payer's
   > feedback, same chat: "the transfer dey so
   > fast, the receipt show wella… i go use am again"; he noticed the 0.5%
   > fee and paid it anyway; he asked for Bitcoin and Ethereum support
   > (feedback only — Pago is one chain with two stablecoins by design).
   > Two external users tested it, unprompted by the author in the second
   > case; what is not claimed is stranger discovery or scale.

   The longer circuit-2 detail block:

   > Circuit 2 (AmountAtLeast) is taped out on X Layer mainnet, and a
   > **separate** mainnet Pago deployment uses it:
   > `0x5c464E4f392187035B380445663c7C0cdB94D4C9` (verified source).
   > Its mainnet demo invoice `pago-261202-c2demo01` paid 0.1 USD₮0 — 0
   > steps, under the taped 500 threshold — so the circuit refused and the
   > default table `20/0/0` paid; claim showing both transfers:
   > https://www.oklink.com/xlayer/tx/0xeb7fdf08abfcc15ca46807811ac3a88823d05f1d8050ce903ef95fc5f0ea9862
   > — demo route: https://pago-nu.vercel.app/xlayer.html?chainId=196&circuit=2#pay/pago-261202-c2demo01
   > (also the header's "Circuit 2 demo" button). The public app
   > https://pago-nu.vercel.app/ still points at the circuit-1 Pago
   > `0xE0cB4eefd3CFec0bE0399cBbf0D4FA5611A9eDC0` and was not changed.
   > The accepted side (≥500 USD₮0 → rule table `10/10/0` pays) was **not**
   > exercised with real mainnet funds; it is covered by the testnet pair
   > `pago-261201-212835-a`/`-b` and `Circuit2Fork.t.sol` (4/4 against real
   > mainnet state).
3. README rewrite (Claude) shares the story spine above.
