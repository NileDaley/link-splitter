# Link Splitter

Local Chrome extension. Adds a ↗ icon after text that matches a rule (default: `TASK-1234` on github.com).
Clicking it opens the target in Chrome's native split view. Clicking another one while a split is open
replaces the other side.

Needs Chrome 155+ for split view (older versions open a normal adjacent tab).

## Install

`chrome://extensions` → Developer mode → Load unpacked → pick this folder.

## Rules

Extension options page, JSON array: `{ "sites": ["github.com"], "pattern": "TASK-\\d+", "url": "https://issues.example.com/$0" }`.
`$0` is the match, `$1`… are regex groups. Reload pages after saving.

## Test

`node test.js` (matching logic only).
