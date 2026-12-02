# Vendored dependency

`qrcode.js` is the QR Code Generator by Kazuhiko Arase (MIT), minified and
vendored so the app needs no bundler, no npm install and no CDN at runtime.
Pago's share card uses it to render the invoice URL as a QR code.

Licence: MIT, as published by the upstream package. This file is unmodified
apart from the build step that produced it. To update it, take the package's
browser bundle and replace `qrcode.js`, then bump the `?v=` on the script
tag that loads it in `frontend/pago-onboarding.html`.

(The pre-X-Layer Paylink build also vendored `near-connect.js`, the wallet
connector for the NEAR app; it lives on the `legacy/paylink` branch.)
