# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People signed in to ChatGPT who want to find images in their Library by date, review which files will be affected, and remove eligible matches in bulk.

## Product Purpose

GPT Cleaner previews Library images using paginated file metadata rather than scrolling through Space. The user can stop after reviewing results, move matches to Trash, or permanently delete them after confirmation.

## Operating Context

Chrome Manifest V3 extension. The toolbar popup checks the active tab and offers either a link to Space or an explicit preview. The preview runs in an isolated panel on supported ChatGPT pages. There is no build step for local use.

## Capabilities and Constraints

- Support relative age and exact local date filters, undated images, preview-only files, optional thumbnails and incremental display of results.
- A complete scan and account check are required for removal. Confirm the count and scope of all eligible matches, including rows beyond the visible list. Keep Trash distinct from irreversible deletion.
- Show meaningful progress, stop, retry and failure states. Do not expose throughput, request pacing, concurrency, batch or rate-limit diagnostics to users. Preserve internal safeguards.
- Keep session and Library data in memory. Send requests only to ChatGPT. Remember the theme locally across sessions and share it between the popup and preview.

## Brand Commitments

GPT Cleaner is independent of OpenAI. Use a clean, direct interface, dark by default with a light option and an upper-right sun/moon control.

## Evidence on Hand

Product icon: `extension/icons/`. Existing sample-data screenshots and listing: `store/`. Privacy disclosures: `PRIVACY.md`. Offline behavior tests: `tests/`.

## Accessibility & Inclusion

Preserve keyboard navigation, focus on cancellation during confirmation, Escape to cancel, labeled controls and accessible status updates in both themes.
