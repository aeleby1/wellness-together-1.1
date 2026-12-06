WELLNESS TOGETHER — VERSION 1.0 LOCAL BETA

Quick start: extract ZIP. On a computer with Python, open a terminal in the extracted folder and run python -m http.server 8000. Visit http://localhost:8000. Alternatively open index.html directly for local features (browser storage behavior varies; camera/PWA require secure origin).

Publish: create a static hosting account (e.g. Netlify), use its manual deployment option and upload the extracted folder containing index.html. Use the resulting HTTPS URL. On iPhone open in Safari, Share > Add to Home Screen. Send the same URL to others. Each browser has independent local records; sharing the URL does not share records. App name in Me changes the interface; change manifest.json and icons before publishing to change the installed brand.

Food lookup: enter barcode or use camera. Open Food Facts API supplies nutrition; check against packaging. Internet required. Native BarcodeDetector or externally loaded ZXing scanner is used depending on browser. Manual entry works offline. Source: https://world.openfoodfacts.org/ (database ODbL; review attribution and license before commercial release). The scanner CDN is an external dependency. Do not assume all products are covered.

Set goals and appearance in Me. Enter height in inches, weight in pounds. Progress stores dated check-ins and daily steps. Together is a local combined challenge planner; enter partner progress manually with consent. Notes are local, not messages. Export JSON backups; no restore interface yet. Browser storage is not encrypted by the app and can be cleared by browser or device. Avoid shared devices.

Future accounts: future-schema.sql is a starter for Supabase SQL editor, not a complete backend. Social tables intentionally deny client access until secure membership, invitation acceptance, authorization policies, account deletion and sync are implemented and tested. Never expose service role keys. Do not collect other people's health data in production until privacy/security review.

Validation: JavaScript syntax checked with Node. Live API, camera, browser persistence, accessibility, PWA installation and SQL execution require real-device testing. No public deployment performed. No wearable integrations. No medical recommendations or preset nutrition targets.
