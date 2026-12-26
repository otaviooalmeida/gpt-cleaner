# GPT Cleaner

A Chrome extension that previews ChatGPT Library images by timestamp and lets you move matches to Trash or permanently delete them. It fetches metadata in pages without scrolling Space.

## Use

1. Open `chrome://extensions`, enable **Developer mode** and choose **Load unpacked**. Select the `extension/` directory. If GPT Cleaner is already installed, reload the extension and refresh the ChatGPT tab.
2. Sign in, open [ChatGPT Space](https://chatgpt.com/space?tab=all&storage_cleanup=true&category=images) and click GPT Cleaner in Chrome's Extensions menu.
3. Choose an age under **Delete from** to preview images that old or older. For example, **3 months ago and older** includes images through the same local time three calendar months ago. Shorter months use their last day if needed. **Refresh** recalculates the cutoff.
   Expand **Or select an exact date range** to inspect the cutoff or edit **From**, **Through**, or both in your local timezone. Both endpoints include the entire selected second. **All dates** and **Clear dates** show all retrieved images.
4. **Stop** keeps partial results. **Refresh** starts a fresh scan. Results are sorted newest first after loading. **Show more** displays another 40 matches without fetching another Library page.
5. Once loading completes, review the range and count. Both actions cover all eligible matches, including rows beyond the displayed 40. **With both dates empty, this includes every eligible image retrieved.**
   - **Move to Trash** asks for confirmation. [ChatGPT lets you restore files for up to 30 days when Trash is available](https://help.openai.com/en/articles/20001052-using-library-to-manage-files-in-chatgpt).
   - **Permanently delete** asks you to type `DELETE` followed by a space and the matching count, such as `DELETE 12`. **This skips Trash and cannot be undone.** GPT Cleaner never empties Trash or targets files already in it.

**Recorded** means the Library record timestamp. **Uploaded** is the fallback when the record timestamp is missing or invalid. Neither establishes when the original photo was taken. Undated images appear only with both filters empty. Thumbnails are optional.

## Deletion and throughput

Deletion requires a complete scan and a matching signed-in account at confirmation. Files marked shared or missing required identifiers stay preview-only. **Stop** cancels queued requests and retries. Up to three requests already in flight can still finish, covering up to 75 images for Trash or 3 for permanent deletion. The panel counts confirmed results as they arrive.

Trash sends [up to 25 images per request](https://gist.github.com/ElektroStudios/26c7997f9583a07a45845c74861ec3c2). Permanent deletion groups images locally in batches of 25. The panel shows the current batch and the total number of confirmed images. Each batch finishes, including retries, before the next starts. ChatGPT still receives one `DELETE` request with `soft_delete=false` per image. Direct deletion of active files has only been tested with mock responses. If ChatGPT rejects it, GPT Cleaner stops without moving the image to Trash.

ChatGPT can [report individual failures even on HTTP 200](https://community.openai.com/t/unable-to-delete-a-specific-file-from-space-delete-batch-returns-409/1411257). GPT Cleaner counts only images confirmed by Library ID. If a batch is incomplete or ambiguous, it stops without replaying the batch. Refresh the Library before trying again.

The panel reports average pages or confirmed images per second. These are local pacing settings for one open panel. ChatGPT's actual Library limits are unpublished and may vary.

| Operation | Starting interval | Fastest interval |
| --- | ---: | ---: |
| List Library pages | 150 ms | 100 ms |
| Move one batch to Trash | 500 ms | 250 ms |
| Permanently delete one image | 500 ms | 250 ms |

Both deletion modes share a limit of three active requests per panel. Starts are staggered across the whole queue. Every four successful requests shorten the interval by 20% down to the current minimum.

An HTTP 429 pauses the queue. Overlapping rate limits use the longest cooldown and slow the queue once. The extension honors `Retry-After` and waits at least 5 then 10 seconds for up to two retries per rejected request. It resumes with one active request and doubles the interval. A long server cooldown can also raise the minimum interval based on recent starts. Every four successes restore one concurrency slot, up to three.

A wait over 60 seconds or another error stops new requests. Already dispatched requests finish, and the extension keeps their confirmed results. Only HTTP 429 responses trigger automatic retries.

## Scope and limitations

The extension uses the signed-in tab's session and the undocumented Library endpoints [also used by ChatGPT-bulk-delete-chats](https://github.com/johnvouros/ChatGPT-bulk-delete-chats/blob/main/library-core.js). It filters returned files by image MIME type, falling back to filename when missing. Space's active filters do not limit the results. Folders are skipped, and coverage depends on what the listing returns.

Requests go to ChatGPT. The extension keeps the session and results in memory and uses no external server or API key. The listing may change or become unavailable. A partial preview is not a full count.

Run `node --test tests/library.test.cjs` with Node.js 22+ for offline tests. No build step is required.
