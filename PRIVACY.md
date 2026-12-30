# GPT Cleaner privacy policy

Last updated December 30, 2026

GPT Cleaner is an independent Chrome extension for reviewing and removing images from your ChatGPT Library by date. It is not affiliated with or endorsed by OpenAI.

## What the extension accesses

- **Active tab.** When you open GPT Cleaner, it checks the active tab's URL to see whether you are on a supported ChatGPT Library or Space page. It does not track browsing history or monitor other tabs.
- **ChatGPT session.** When you request a preview, the extension asks ChatGPT for your current session. It uses the session access token to authenticate requests and user and account identifiers to check that the account has not changed before a removal. It does not ask for your password.
- **Library data.** ChatGPT returns pages of file and folder metadata, which can include non-image files. The extension checks file types, names, identifiers, dates, access and Trash status. It displays matching image details and requests available thumbnails from ChatGPT. It filters dates in your browser.
- **Removal requests.** After you confirm, the extension sends the relevant file names and identifiers to ChatGPT to move eligible matches to Trash or delete them permanently. This can include matches beyond the rows shown. Permanent deletion cannot be undone.

## Where the data goes

GPT Cleaner communicates directly with ChatGPT over HTTPS. The extension has no developer-operated server, analytics, advertising or tracking tools. It does not send your session, files or browsing information to its developer or to any other service. ChatGPT handles the requests it receives under [OpenAI's privacy policy](https://openai.com/policies/privacy-policy/).

GPT Cleaner's use and transfer of user data follow the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use), including its Limited Use requirements. The extension uses this information only for the features described above. The developer does not sell it, use it for advertising or credit decisions, or receive it for human review.

## Retention and control

GPT Cleaner saves only your light or dark theme preference in Chrome’s local extension storage. This setting is shared by the popup and preview on this device and is not synced to other devices.

GPT Cleaner processes session data and preview results in memory. It does not write them to extension storage or a database. Closing the preview or leaving the page stops queued work. Requests already sent to ChatGPT may still finish. Your browser and ChatGPT manage their own caches and session data.

You can close the panel without confirming a removal, manage your files in ChatGPT, or uninstall GPT Cleaner in Chrome. Uninstalling the extension does not reverse changes you already confirmed in ChatGPT.

## Contact

For privacy questions, contact the maintainer through [the project's issue tracker](https://github.com/otaviooalmeida/gpt-cleaner/issues). Issues are public. Please leave out account details, file names, images, session tokens and other private information.
