# GPT Cleaner

A read-only Chrome extension that previews ChatGPT Library images by timestamp. It fetches metadata in pages without scrolling Space or selecting or deleting files.

## Use

1. Open `chrome://extensions`, enable **Developer mode** and choose **Load unpacked**. Select the `extension/` directory. If GPT Cleaner is already installed, reload the extension and refresh the ChatGPT tab.
2. Sign in, open [ChatGPT Space](https://chatgpt.com/space?tab=all&storage_cleanup=true&category=images) and click GPT Cleaner in Chrome's Extensions menu.
3. Enter **From**, **Through**, or both in your local timezone. Both endpoints include the entire selected second. **Clear dates** shows all retrieved images.
4. **Stop** keeps partial results. **Refresh** starts a fresh scan. Results are sorted newest first after loading. **Show more** displays another 40 matches without fetching another Library page.

**Recorded** means the Library record timestamp. **Uploaded** is the fallback when the record timestamp is missing or invalid. Neither establishes when the original photo was taken. Undated images appear only with both filters empty. Thumbnails are optional.

## Scope and limitations

The extension uses the signed-in tab's session and the undocumented Library listing [also used by ChatGPT-bulk-delete-chats](https://github.com/johnvouros/ChatGPT-bulk-delete-chats/blob/main/library-core.js). It filters returned files by image MIME type, falling back to filename when missing. Space's active filters do not limit the results. Folders are skipped, and coverage depends on what the listing returns.

Requests go to ChatGPT. The extension keeps the session and results in memory and uses no external server or API key. The listing may change or become unavailable. A partial preview is not a full count.

Run `node --test tests/library.test.cjs` with Node.js 22+ for offline tests. No build step is required.
