# <img src="extension/icons/48.png" width="32" height="32" alt=""> GPT Cleaner

GPT Cleaner is a Chrome extension for finding and removing images from your ChatGPT Library by date. Preview the matches, then move them to Trash or delete them permanently.

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/gpt-cleaner/mlolocmgcjnnalkcnkhochkjojabhach)** · [Install in Developer mode](#install-in-developer-mode) · [Privacy policy](PRIVACY.md) · [Report an issue](https://github.com/otaviooalmeida/gpt-cleaner/issues)

<p>
  <a href="store/01-filter.png"><img src="store/01-filter.png" width="32%" alt="Filter Library images by age"></a>
  <a href="store/02-range.png"><img src="store/02-range.png" width="32%" alt="Set an exact date range"></a>
  <a href="store/03-review.png"><img src="store/03-review.png" width="32%" alt="Review the image count and date range before confirming"></a>
</p>

## Usage

1. Sign in to ChatGPT and open [ChatGPT Space](https://chatgpt.com/space?tab=all&storage_cleanup=true&category=images).
2. Open Chrome’s **Extensions** menu, select **GPT Cleaner**, then click **Preview images**.
3. Choose a preset such as **3 months ago and older**, or select **Exact date range** to edit the dates in your local time zone.
4. Wait for the scan to finish, then review the matching images. Click the date strip to see exact times.
5. Choose **Move to Trash** or **Delete permanently**. Check the image count and date range before confirming.

> [!WARNING]
> Both actions apply to **all eligible matches**, including images beyond the visible rows. **All dates** includes undated images. Permanent deletion skips Trash and cannot be undone. **Stop** cancels queued requests, but requests already sent may still finish.

The popup and preview open in dark mode by default. Use the sun or moon in the upper right to switch themes. Chrome saves this preference locally.

## Install in Developer mode

Chrome can load the extension directly from source. No build step or package installation is required.

1. [Download the source ZIP](https://github.com/otaviooalmeida/gpt-cleaner/archive/refs/heads/master.zip) and extract it, or clone this repository.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Click **Load unpacked** and select the `extension/` folder that contains `manifest.json`, not the repository root.
4. Refresh any open ChatGPT tabs and follow the [usage instructions](#usage).

After changing the source, click **Reload** on the GPT Cleaner card in `chrome://extensions` and refresh the ChatGPT tab.

## Privacy and limitations

- GPT Cleaner sends requests directly to ChatGPT using your existing session. It keeps session data and results in memory, uses no analytics and requires no API key.
- Dates refer to the Library record or upload time, not necessarily when a photo was taken. Filters on the Space page do not limit the scan.
- GPT Cleaner uses undocumented ChatGPT endpoints that may change. Folder contents may be missing. Files marked **Preview only** are excluded from removal.
- Permanent deletion has been tested with simulated responses only. If ChatGPT rejects a request, GPT Cleaner stops without moving the image to Trash.

## Development

Run the offline tests with Node.js 22 or later:

```sh
node --test tests/*.test.cjs
```

Run `./scripts/package.sh` to test and package the extension as `dist/gpt-cleaner-<version>.zip`. Packaging also requires Bash, `zip` and `unzip`. See the [Chrome Web Store release guide](store/listing.md) for listing assets and reviewer instructions.

---

GPT Cleaner is an independent project and is not affiliated with or endorsed by OpenAI.
