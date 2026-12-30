---
version: 1
slug: "extension-preview-js"
primary_target: "extension/preview.js"
related_targets: ["extension/popup.html","extension/popup.js"]
---

# GPT Cleaner • Library panel and toolbar popup

Mode: Operate. People review images in a signed-in browser, often alongside a dark ChatGPT tab at night. Respect daylight use with a remembered light option. No developer metrics.

## Direction contract

**THESIS:** Make the date cutoff visible before removal rather than burying it inside a filter.

**OWN-WORLD:** Restrained ink blue #111c2c, ice #a7dbff, coral for irreversible actions, system UI with tabular dates. Invert on pale blue for daylight.

**STORY:** Preview, filter, verify boundaries and match count, then confirm or cancel. Changing age updates the connected endpoints together; open the line to edit them. Short ease-out on expansion only.

**FIRST VIEWPORT:** 440px panel. Branded header with theme and close, Library images title, calendar select, paired dates, count and refresh, 46px thumbnails with right-aligned dates, then full-width ice Trash and separate permanent action. Popup shares header and action.

**FORM:** Date window, rail ticket boundaries, position 4, seed:142e791ee9e0b9db.

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
