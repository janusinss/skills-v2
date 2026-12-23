---
name: "chrome-extensions"
description: "Build Manifest V3 Chrome Extensions, side panels, and CSP sandboxes. Use for Chrome add-ons."
license: "Apache-2.0"
---

# Chrome Extensions

Build production-quality Chrome extensions using Manifest V3 and publish them to the Chrome Web Store.

## Core Summary

### Part 1: Building Extensions (MV3 Only)

Read [references/mandatory-rules.md](references/mandatory-rules.md) before writing extension code. Key non-negotiables:

- **Manifest V3 only:** `background.service_worker`, `chrome.action`, `chrome.scripting.executeScript`, separate `host_permissions`, no inline scripts or inline event handlers.
- **Ephemeral async runtime:** Use `async/await` everywhere (no `.then()` chains), persist state in `chrome.storage` (not service-worker globals), use `chrome.alarms` instead of timers, and `return true` in async `onMessage` listeners.
- **Permissions, panels & sandboxes:** Add `"action": {}` when calling `chrome.action.*`, declare `tabs` for `tab.url`, trigger `sidePanel.open()` explicitly (or `openPanelOnActionClick: true`, never `openPanelOnActionIconClick`), use `sandbox`/`blob`/`srcdoc` instead of `eval()`, and keep `chrome.permissions.request()` synchronous before any `await`.
- **Assets, capture & user scripts:** Only reference icon/notification files you create (or omit/use data URLs), lock capture state in `chrome.storage.session`, pass `targetTab` to `desktopCapture`, use `chrome.windows.getAll/getLastFocused/getCurrent` (no `.query()`), and restrict offscreen documents to Web APIs + `chrome.runtime`.

### Part 2: Publishing to the Chrome Web Store

Read [references/webstore-publishing-and-checklist.md](references/webstore-publishing-and-checklist.md) to create/update `CHROMEWEBSTORE.md` from real project files and run the pre-delivery Output Checklist:

- Write benefit-oriented store copy (no implementation/API jargon) with specific plain-English justifications for every `permission` and `host_permission`.
- Keep privacy policy URL live and aligned with data-use disclosures, include at least 1 screenshot (`1280x800` or `640x400`), and exclude `.git/`, `node_modules/`, `.env`, and `CHROMEWEBSTORE.md` from the ZIP.

## Reference Files

Read the relevant guide before writing code or store copy:

| Topic | Reference |
|---|---|
| Mandatory Rules 1–20 & MV3 invariants | [references/mandatory-rules.md](references/mandatory-rules.md) |
| Web Store workflow & Output Checklist | [references/webstore-publishing-and-checklist.md](references/webstore-publishing-and-checklist.md) |
| Permissions | [references/extensions/permissions.md](references/extensions/permissions.md) |
| Side panels | [references/extensions/side-panel.md](references/extensions/side-panel.md) |
| Content scripts & DOM | [references/extensions/content-scripts.md](references/extensions/content-scripts.md) |
| Popups | [references/extensions/popup-ui.md](references/extensions/popup-ui.md) |
| Service worker lifetime | [references/extensions/service-worker.md](references/extensions/service-worker.md) |
| Code execution & CSP | [references/extensions/csp-sandbox.md](references/extensions/csp-sandbox.md) |
| API calls | [references/extensions/api-calling.md](references/extensions/api-calling.md) |
| Declarative Net Request | [references/extensions/declarative-net-request.md](references/extensions/declarative-net-request.md) |
| Chrome Prompt API | [references/extensions/prompt-api.md](references/extensions/prompt-api.md) |
| DevTools panels | [references/extensions/devtools.md](references/extensions/devtools.md) |
| Authentication | [references/extensions/auth-identity.md](references/extensions/auth-identity.md) |
| Context menus | [references/extensions/context-menus.md](references/extensions/context-menus.md) |
| Omnibox | [references/extensions/omnibox.md](references/extensions/omnibox.md) |
| Storage | [references/extensions/storage.md](references/extensions/storage.md) |
| Tab & window management | [references/extensions/tab-management.md](references/extensions/tab-management.md) |
| Tab/desktop capture | [references/extensions/media-capture.md](references/extensions/media-capture.md) |
| User scripts | [references/extensions/user-scripts.md](references/extensions/user-scripts.md) |
| Message passing | [references/extensions/message-passing.md](references/extensions/message-passing.md) |
| Icons | [references/extensions/icons.md](references/extensions/icons.md) |
| CHROMEWEBSTORE.md template | [references/webstore/chromewebstore-template.md](references/webstore/chromewebstore-template.md) |
| Privacy policy guidance | [references/webstore/privacy-policy.md](references/webstore/privacy-policy.md) |
| Pre-publish review checklist | [references/webstore/review-checklist.md](references/webstore/review-checklist.md) |
| Store listing tips & rejections | [references/webstore/store-listing.md](references/webstore/store-listing.md) |
