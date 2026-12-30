# GPT Cleaner

A Chrome extension that previews ChatGPT Library images by timestamp and lets you move matches to Trash or permanently delete them. It fetches metadata in pages without scrolling Space.

Independent extension, unaffiliated with OpenAI. Read the [privacy policy](PRIVACY.md) for details about session and Library data.

## Use

1. Open `chrome://extensions`, enable **Developer mode** and choose **Load unpacked**. Select the `extension/` directory. If GPT Cleaner is already installed, reload the extension and refresh the ChatGPT tab.
2. Sign in, open [ChatGPT Space](https://chatgpt.com/space?tab=all&storage_cleanup=true&category=images), click GPT Cleaner in Chrome's Extensions menu and choose **Preview images**. On other pages, choose **Open ChatGPT Space** and click the extension again in the new tab.
3. Choose an age under **Delete from** to preview images that old or older. For example, **3 months ago and older** includes images through the same local time three calendar months ago. Shorter months use their last day if needed. **Refresh** recalculates the cutoff.
   Expand **Or select an exact date range** to inspect the cutoff or edit **From**, **Through**, or both in your local timezone. Both endpoints include the entire selected second. **All dates** and **Clear dates** show all retrieved images.
4. **Stop** keeps partial results. **Refresh** starts a fresh scan. Results are sorted newest first after loading. **Show more** displays another 40 matches without fetching another Library page.
5. Once loading completes, choose an action. Review the count and date range in the panel, then click the confirmation button. **Cancel**, Escape, or a filter change dismisses the confirmation. Both actions cover all eligible matches, including rows beyond the displayed 40. **With both dates empty, this includes every eligible image retrieved.**
   - **Move to Trash** sends the matches to Trash. [ChatGPT lets you restore files for up to 30 days when Trash is available](https://help.openai.com/en/articles/20001052-using-library-to-manage-files-in-chatgpt).
   - **Permanently delete** skips Trash and **cannot be undone**. GPT Cleaner never empties Trash or targets files already in it.

**Recorded** means the Library record timestamp. **Uploaded** is the fallback when the record timestamp is missing or invalid. Neither establishes when the original photo was taken. Undated images appear only with both filters empty. Thumbnails are optional.

## Deletion and throughput

Deletion requires a complete scan and a matching signed-in account at confirmation. Files marked shared or missing required identifiers stay preview-only. **Stop** cancels queued requests and retries. Active requests can still finish, covering up to 75 images for Trash or 80 for permanent deletion. The panel counts confirmed results as they arrive.

Trash sends [up to 25 images per request](https://gist.github.com/ElektroStudios/26c7997f9583a07a45845c74861ec3c2). Permanent deletion uses one continuous queue. The panel groups progress by 25 confirmed images. A slow response at a group boundary leaves other slots free to process more images. ChatGPT still receives one `DELETE` request with `soft_delete=false` per image. Direct deletion of active files has only been tested with mock responses. If ChatGPT rejects it, GPT Cleaner stops without moving the image to Trash.

ChatGPT can [report individual failures even on HTTP 200](https://community.openai.com/t/unable-to-delete-a-specific-file-from-space-delete-batch-returns-409/1411257). GPT Cleaner counts only images confirmed by Library ID. If a batch is incomplete or ambiguous, it stops without replaying the batch. Refresh the Library before trying again.

The panel reports average pages or confirmed images per second. These are local pacing settings for one open panel. ChatGPT's actual Library limits are unpublished and may vary.

| Operation | Starting interval | Fastest interval |
| --- | ---: | ---: |
| List Library pages | 150 ms | 100 ms |
| Move one batch to Trash | 500 ms | 250 ms |
| Permanently delete one image | 400 ms | 125 ms |

Trash stays capped at three active requests. Permanent deletion starts with 72 slots and spaces requests 400 ms apart. The panel shows active requests out of 80 alongside the current limit. When the limit drops, requests already in flight can briefly exceed it.

Permanent deletion compares the median response time of the latest five confirmations with the first five (baseline minimum 250 ms). At twice the baseline it halves the slot limit once. At three times the baseline it caps the limit at 12. With more than four active requests and work waiting, ten seconds without a confirmation lowers the limit to four, even during startup.

After a slowdown, four healthy responses from newly started requests allow recovery in steps of four up to 12 slots. The throughput checks then take over. If a stall happens before the baseline is known, the first responses establish it and the queue can recover gradually to its original limit.

Permanent deletion measures confirmed images per second over at least one second and twice the current slot count (minimum four confirmations). After establishing a baseline, it tests four more slots at a time (two below 72) when the queue is full and throughput holds steady or improves. It keeps the increase only if throughput improves by at least 3%. The maximum is 80 slots.

If throughput drops by more than 10% at the same concurrency, the limiter removes two slots. If that improves throughput by more than 10%, it tries another reduction. If throughput falls by more than 5% after a cut, it can try adding slots back. Otherwise it holds the smaller queue for one measurement before testing an increase. After a 429 it adds only one slot at a time.

Each mode tracks its own pace. Every four successful requests shorten the interval between starts by 20% down to the current minimum. Trash also recovers one slot at a time after throttling.

An HTTP 429 pauses both modes. Overlapping rate limits use the longest cooldown and slow the queue once. The extension honors `Retry-After` and waits at least 5 then 10 seconds for up to two retries per rejected request. The throttled mode resumes with one active request and doubles its interval. A long server cooldown can also raise the minimum interval. The estimate includes the time from the first recent request through the 429 response and the server’s retry delay.

A wait over 60 seconds or another error stops new requests. Already dispatched requests finish, and the extension keeps their confirmed results. Only HTTP 429 responses trigger automatic retries.

## Scope and limitations

The extension uses the signed-in tab's session and the undocumented Library endpoints [also used by ChatGPT-bulk-delete-chats](https://github.com/johnvouros/ChatGPT-bulk-delete-chats/blob/main/library-core.js). It filters returned files by image MIME type, falling back to filename when missing. Space's active filters do not limit the results. Folders are skipped, and coverage depends on what the listing returns.

Requests go to ChatGPT. The extension keeps the session and results in memory and uses no external server or API key. The listing may change or become unavailable. A partial preview is not a full count.

## Tests and Chrome Web Store package

Run `node --test tests/*.test.cjs` with Node.js 22+ for offline tests. No build step is required to load the extension locally.

Run `./scripts/package.sh` with Bash, Node.js, zip and unzip to run the tests and build `dist/gpt-cleaner-<version>.zip` from the files needed at runtime. Increase the manifest version before each new upload. The [listing and reviewer instructions](store/listing.md) and store graphics stay outside the package.
