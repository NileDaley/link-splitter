# Link Splitter

Local Chrome extension. Adds a ↗ icon after text that matches a rule (default: `TASK-1234` on github.com).
Clicking it opens the target in Chrome's native split view. Clicking another one while a split is open
replaces the other side.

Needs Chrome 155+ for split view (older versions open a normal adjacent tab).

<img src="docs/images/rules-overview.png" alt="Link Splitter with fictional project-ticket and preview-environment rules active, and a help-article rule paused" width="560" />

*Screenshots use fictional example data.*

<details>
<summary>See an example rule and its live preview</summary>

<img src="docs/images/rule-editor.png" alt="Example rule matching TASK-* on GitHub and previewing TASK-128 as https://issues.example.com/TASK-128 in split view" width="520" />

</details>

## Install

`chrome://extensions` → Developer mode → Load unpacked → pick this folder.

## Rules

Click the toolbar icon to see your rules and their Active, Paused, or Needs setup status. Click a rule to
expand its editor, or choose **Open in tab** for more room. Each rule has
the sites it runs on, the text to look for, and the link to open. Use `*` for the part that changes:

- Text like `TASK-*` → link `https://issues.example.com/TASK-*`. Each `*` in the link is filled in
  with what the matching `*` found. `*` matches letters, numbers, `-` and `_`.
- Choose whether the link opens in a split view (default) or a new tab.
- "Give it a try" previews the matching text, destination, and what each `*` caught, without opening a link.
- Deleted a rule by accident? **Undo** restores the last deleted rule while the settings page stays open.
- Dismiss the introduction with **×**. It stays hidden in the popup and options page on this browser.

Rules written as regex before simple mode existed show an "Advanced" badge and keep working (`$0` is the match,
`$1`… are groups). Changes save automatically and apply to open pages immediately. If saving fails, a message
and **Retry save** button appear. Under **Backup & restore**, choose **Download JSON** to save
`link-splitter-rules.json`, or **Import JSON file** to restore one. Copy/paste also remains available.
Both formats use the same JSON array of rules; the local banner preference is not included.
Restoring and resetting ask before replacing existing rules. Invalid JSON leaves your rules unchanged.

## Test

`node test.js` (matching and validation logic only).

## Icon

`icons/icon.svg` is the source. PNGs were rendered from it at 16/32/48/128.
