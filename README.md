# XShot Tweet Screenshotter

Capture clean screenshots of posts on [x.com](https://x.com) with a single click. The extension adds a "Save shot" button to every tweet; clicking it saves a cropped PNG to your Downloads folder and copies the same image to your clipboard for instant sharing.

## Features

- Camera icon added to each tweet's action bar for a native look and feel.
- Accurate viewport capture that crops precisely to the tweet container.
- Automatic download with timestamped filenames.
- Immediate clipboard copy via the modern `ClipboardItem` API.
- Button auto-hides during capture and restores afterward so screenshots stay clean.

## Installation

1. Clone or download this repository.
2. In Chrome, open `chrome://extensions`.
3. Toggle **Developer mode** (top-right).
4. Choose **Load unpacked** and select this project folder.

Chrome will load the extension immediately. The button only appears on `x.com` tabs.

## Usage

1. Navigate to a tweet on `x.com`.
2. Locate the blue camera icon at the far right of the tweet's action bar.
3. Click the icon. The tweet scrolls into view, the screenshot runs, and a PNG downloads to your `Downloads` folder while the image is copied to your clipboard.
4. Paste the clipboard image wherever you need (docs, chat, etc.).

A brief success or error state appears on the button so you know the outcome.

## Permissions

- `scripting` to run the content script only on X tabs.
- `downloads` to save the generated PNG automatically.
- `clipboardWrite` to copy screenshots to your clipboard.
- Host permissions for `https://x.com/*` plus `<all_urls>` so Chrome lets the background worker call `tabs.captureVisibleTab` during the capture workflow.

## Known Limitations

- Chrome can only capture the *visible* portion of the page. Tweets taller than the viewport will be clipped; scroll until the whole post fits before capturing.
- Copy-to-clipboard requires Chrome 104+ and may fail on managed devices if clipboard access is restricted. The download still succeeds in that case.
- The extension targets the current X layout (articles tagged with `data-testid="tweet"`). Significant DOM changes by X may require selector updates.
- The capture flow waits briefly for tweet media to settle; extremely large or dynamically replaced embeds might still shift if X re-renders after capture.

## Development

All scripts are plain JavaScript and CSS loaded directly from the extension; no build step is required.

To regenerate the placeholder icons you can run:

```bash
python tools/generate_icons.py
```

(Or replace them with your own artwork in `icons/`.)

PRs for additional polish (e.g., better styling, multi-tweet capture) are welcome.
