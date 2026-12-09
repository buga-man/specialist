---
name: playwright-cli
description: "Automate browser interactions, test web pages and work with Playwright tests."
---

# Browser Automation with playwright-cli

## Quick start

```bash
# open new browser
playwright-cli open
# navigate to a page
playwright-cli goto https://playwright.dev
# interact with the page using refs from the snapshot
playwright-cli click e15
playwright-cli type "page.click"
playwright-cli press Enter
# take a screenshot (rarely used, as snapshot is more common)
playwright-cli screenshot
# close the browser
playwright-cli close
```

## Commands

Полный каталог команд (core, navigation, keyboard, mouse, tabs, storage,
network и далее) — `references/commands.md`.
