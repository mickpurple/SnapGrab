# SnapGrab

SnapGrab is a Chrome extension for collecting images from the web, editing them in one place, and downloading the final versions in bulk.

Right-click any image and choose **SnapGrab** to add it to your marked list. Open the marked images page to review everything you saved, filter the list, adjust each image independently, preview edits live, and download the selected results.

## Features

- Right-click **Add to SnapGrab** on any image to add it to the marked list (toolbar badge shows the count)
- Click the toolbar icon to open the marked-images workspace (reuses an existing tab when possible)
- Per-image edit settings (saved with the list), plus **Apply edits to selected**
- Live preview before download (scaled for speed; export is full resolution)
- Batch download with progress bar and cancel; collision-safe filenames within a batch
- **WASM compression** on download: MozJPEG, libwebp, OxiPNG (via [jSquash](https://github.com/jamsinclair/jSquash))
- Optional **TinyPNG** post-compress (API key in Settings; auto-saves in the gallery)
- Filters: search, tags (click a tag chip to filter), orientation, minimum width/height, sort, clear filters
- Resize with contain, cover, and stretch fit modes + size presets
- Rotate and flip controls
- Brightness, contrast, saturation, and grayscale adjustments
- Export as JPEG, PNG, or WebP with a quality slider (hidden for PNG)
- Download original (source file, no re-encode) or copy image URL
- Open the source page from each card
- Custom download folder
- Per-image file names (optional; default auto-generated names otherwise)
- Dark mode follows system preference
- Keyboard: arrows move · Space select · ⌘/Ctrl+A select visible · Delete remove · ⌘/Ctrl+Enter download · `/` search

Local compression runs on your device. TinyPNG only runs if you enable it and provide an API key.

## Install Locally

1. Clone or download this repository.
2. If `vendor/` is missing, run `npm install` (copies WASM codecs into `vendor/`).
3. Open Chrome and go to `chrome://extensions`.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select this project folder.

After loading the extension, right-click any image on a webpage and choose **SnapGrab**.

## Usage

### Mark Images

Right-click an image and choose **SnapGrab**.

A badge on the extension icon shows how many images are marked. Click the icon to open the marked-images page.

### Edit And Batch Download

On the marked-images page:

1. Select the image you want to edit.
2. Optionally set a **File name** for that image (leave blank for the default).
3. Use the right-side controls for resize, orientation, and color.
4. Under **Export**, choose **Format** and **Quality**.
5. Click **Download selected**.

Each download is re-encoded with local WASM codecs. Use **Download original** on a single image if you need the source file unchanged.

### TinyPNG (optional)

1. Open **Options** (extension icon → Options, or popup → All settings).
2. Enable **Further compress with TinyPNG**.
3. Paste your API key from [tinypng.com/developers](https://tinypng.com/developers).
4. Save.

When enabled, each export is encoded locally first, then uploaded to TinyPNG for an extra pass. The API key stays in `chrome.storage.local` on this device only.

### Settings

- **Gallery** (left sidebar → Download & compression): folder + TinyPNG (auto-saves)
- **Options page** (right-click extension icon → Options): same settings

Downloads are saved under your browser Downloads directory in the configured folder.

## Permissions

| Permission | Why |
| --- | --- |
| `contextMenus` | Adds SnapGrab to the image right-click menu |
| `downloads` | Saves original or edited images |
| `storage` | Stores settings (sync) and marked list / API key (local) |
| `notifications` | Brief confirmation when an image is marked |
| `host_permissions: <all_urls>` | Gallery fetch for previews and edited exports |
| `host_permissions: https://api.tinify.com/*` | Optional TinyPNG API |

Marked list is capped at **500** images (newest kept).

## Project Structure

```text
.
├── background.js
├── gallery.html / gallery/
├── shared/
│   ├── constants.js
│   ├── edits.js            # Canvas edit pipeline
│   ├── compress.js         # WASM encode + size helpers
│   ├── tinify.js           # TinyPNG API
│   ├── storage.js
│   ├── path.js
│   └── downloads.js
├── vendor/                 # Vendored jSquash WASM codecs (npm postinstall)
├── scripts/vendor-codecs.mjs
├── options.html / options.js
├── popup.html / popup.js   # optional / legacy; icon opens gallery directly
├── manifest.json
└── package.json
```

## Development

Manifest V3, ES modules. WASM codecs are vendored under `vendor/` so the unpacked extension does not depend on resolving `node_modules` at runtime.

```bash
npm install          # installs codecs + runs vendor script
npm run vendor       # re-copy vendor/ from node_modules
npm run check        # syntax-check entry modules + manifest
```

After editing files:

1. Go to `chrome://extensions`.
2. Find SnapGrab → reload.
3. Test the gallery export path (WASM) and optionally TinyPNG with a key.

## Privacy

Marked images and settings stay in Chrome storage on your device. There is no SnapGrab server or analytics. Local WASM encode never leaves the machine. TinyPNG is opt-in: only when enabled does the extension send image bytes to `api.tinify.com`.
