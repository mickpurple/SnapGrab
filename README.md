# SnapGrab

SnapGrab is a Chrome extension for collecting images from the web, editing them in one place, and downloading the final versions in bulk.

Right-click an image, save it immediately, or add it to your marked list. The marked images page lets you review everything you saved, filter the list, adjust each image independently, preview edits live, and download the selected results.

## Features

- Right-click image menu with two SnapGrab actions:
  - Download image
  - Add to marked list
- Dedicated marked-images workspace
- Per-image edit settings
- Live preview before download
- Batch download for selected images
- Basic filters for search, orientation, minimum width, and minimum height
- Resize controls with contain, cover, and stretch fit modes
- Rotate and flip controls
- Brightness, contrast, saturation, and grayscale adjustments
- Export as JPEG, PNG, or WebP
- Custom download folder and filename prefix

## Install Locally

1. Clone or download this repository.
2. Open Chrome and go to `chrome://extensions`.
3. Enable `Developer mode`.
4. Click `Load unpacked`.
5. Select this project folder.

After loading the extension, right-click any image on a webpage and choose `SnapGrab`.

## Usage

### Download One Image

Right-click an image and choose `SnapGrab` > `Download image`.

SnapGrab saves the image into the configured folder inside your browser downloads directory.

### Mark Images For Later

Right-click an image and choose `SnapGrab` > `Add to marked list`.

Open the extension popup and click `Open marked images` to view the gallery page.

### Edit And Batch Download

On the marked-images page:

1. Select the image you want to edit.
2. Use the right-side controls to adjust resize, fit mode, orientation, color, format, and quality.
3. Repeat for any other images.
4. Select the images you want to export.
5. Click `Download selected`.

Each image keeps its own edit settings, so you can export different images with different dimensions, formats, and effects.

## Permissions

SnapGrab uses these Chrome extension permissions:

- `contextMenus`: adds SnapGrab actions to the right-click image menu.
- `downloads`: downloads original or edited images.
- `storage`: stores settings and the marked image list locally in Chrome.
- `host_permissions: <all_urls>`: lets the marked-images page fetch image URLs so previews and edited downloads can be generated.

SnapGrab does not use a remote backend and does not add analytics or tracking.

## Project Structure

```text
.
├── background.js       # Context menu actions and direct downloads
├── gallery.html        # Marked-images workspace UI
├── gallery.js          # Gallery state, filters, previews, edits, and batch export
├── manifest.json       # Chrome extension manifest
├── options.html        # Extension options page
├── options.js          # Options page settings logic
├── popup.html          # Extension popup
├── popup.js            # Popup settings and gallery launcher
└── images/
    ├── icon-v2.png     # Extension icon used by Chrome
    └── icon-v2.svg     # Editable logo source
```

## Development

This is a plain Manifest V3 Chrome extension with no build step.

After editing files:

1. Go to `chrome://extensions`.
2. Find SnapGrab.
3. Click the reload button.
4. Test the popup, context menu, and marked-images page.

Useful checks:

```bash
node --check background.js
node --check popup.js
node --check options.js
node --check gallery.js
python3 -m json.tool manifest.json
```