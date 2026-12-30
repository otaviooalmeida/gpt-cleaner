# GPT Cleaner · Chrome Web Store

## Release files

| Dashboard field | Value |
| --- | --- |
| Package | [gpt-cleaner-0.17.0.zip](../dist/gpt-cleaner-0.17.0.zip) |
| Language | English |
| Category | Art & Design |
| Distribution | Free of charge, public, all regions |
| Store icon | [128 × 128 PNG](../extension/icons/128.png) |
| Screenshots | [Age filter](01-filter.png), [Exact dates](02-range.png), [Confirmation](03-review.png) |
| Optional promotional tiles | [Small](promo-440.png), [Marquee](promo-1400.png) |
| Homepage | https://github.com/otaviooalmeida/gpt-cleaner |
| Support | https://github.com/otaviooalmeida/gpt-cleaner/issues |
| Privacy policy | https://github.com/otaviooalmeida/gpt-cleaner/blob/master/PRIVACY.md |

## Detailed description

Find older images in your ChatGPT Library and review them before moving them to Trash or deleting them permanently. Choose an age such as three months, or set an exact date range in your local time zone.

Open ChatGPT Space while signed in, click GPT Cleaner and choose Preview images. The panel shows file names, Library dates and available thumbnails. A date refers to the Library record or upload time. It may differ from the day you took the photo.

Wait for the scan to finish, then check the number of matches and the date range. Both removal options require confirmation and apply to every eligible match, including rows you haven't scrolled to. With All dates selected, this can include every eligible image found. Permanent deletion skips Trash and cannot be undone. Stop cancels queued requests. Requests already sent can still finish.

GPT Cleaner checks the active tab's URL when you open it. It uses your existing ChatGPT session token and account IDs to load file metadata and thumbnails, verify the account and send confirmed actions to ChatGPT. Results stay in memory. No analytics, developer server or separate API key.

This independent extension is not affiliated with or endorsed by OpenAI. It requires ChatGPT Library access and uses undocumented website endpoints that may change. Folder contents may be missing. Filters on the Space page do not limit the scan.

## Privacy practices

### Single purpose

Help users clean up their own ChatGPT Library images by previewing date matches and removing eligible images only after confirmation.

### activeTab

Check the URL of the tab where the user opened GPT Cleaner. Offer a link to Space elsewhere and allow temporary access to the supported ChatGPT tab for the requested preview. No browsing history is stored.

### scripting

Run the packaged library.js, ui.js and preview.js in the active ChatGPT Space or Library tab when the user chooses Preview images. They display the panel, filter results and send confirmed actions using the existing session. All executable code is bundled.

### storage

Save only the light or dark theme preference in local extension storage so the popup and Library preview remember the same choice. Session data and Library results stay in memory.

### Remote code

No. All executable code is bundled. ChatGPT supplies session and Library data, thumbnails and operation results.

### Data disclosures

Review the dashboard definitions against the [published policy](https://github.com/otaviooalmeida/gpt-cleaner/blob/master/PRIVACY.md). Account for local processing, too.

| Data category | Handling |
| --- | --- |
| Personally identifiable information | User and account identifiers for the account check |
| Authentication information | Session token and same-origin authenticated requests to ChatGPT |
| Website content | Library metadata, file names, identifiers, dates and preview thumbnails |
| Web history | Active tab URL checked only on invocation to recognize supported pages. No history API or browsing log |

The extension does not sell data, transfer it for unrelated purposes, use it for advertising or assess creditworthiness. Review the developer certifications against actual practices before signing.

## Test instructions for the reviewer

1. Sign in to a ChatGPT test account with Library access and a disposable image. No separate extension login or API key is needed.
2. Visit https://chatgpt.com/space?tab=all&storage_cleanup=true&category=images and click GPT Cleaner > Preview images.
3. Wait for the scan to finish. Choose an age or date range, then clear dates to see all images.
4. Click Move to Trash, then Cancel. Open Delete permanently and press Escape. Do not confirm deletion on real files.

## Publisher notes

- The screenshots show the packaged panel with sample data. The test suite uses simulated responses. Direct deletion of active files has not been verified against the live service.
- The [OpenAI brand guidelines](https://openai.com/brand/) ask developers to avoid “GPT” in app names. The [terms of use](https://openai.com/policies/terms-of-use/) restrict automatic data extraction. Review the name and use of undocumented Library endpoints before public distribution.
- For updates, open the existing GPT Cleaner item (`mlolocmgcjnnalkcnkhochkjojabhach`) in the [developer dashboard](https://chrome.google.com/webstore/devconsole). Upload the versioned ZIP under Package. Upload changed PNGs separately. The [publishing guide](https://developer.chrome.com/docs/webstore/publish) explains how to defer publication after review.
