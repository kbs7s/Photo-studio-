# Photo Studio: offline photo printing and design

**Live app:** https://kbs7s.github.io/Photo-studio-/

`index.html` is the entire application in one file: HTML, CSS and JavaScript, with no external libraries and no network requests. On GitHub Pages it is also an installable app (PWA) that keeps working with no internet connection.

## Install on a phone or computer (works offline)

1. Open https://kbs7s.github.io/Photo-studio-/ once while online. The app saves itself for offline use automatically.
2. Install it:
   - **Android (Chrome):** tap **Install app** in the top bar, or menu ⋮ → **Install app / Add to Home screen**.
   - **iPhone / iPad (Safari):** tap Share → **Add to Home Screen**.
   - **Windows / Mac (Chrome or Edge):** click **Install app** in the top bar, or the install icon in the address bar.
3. Launch it from the home screen. It opens full-screen and runs with no connection. Photos and projects are stored on the device, never uploaded.

When a new version is pushed, the installed app downloads it in the background and shows "App updated. Reload to use the new version."

## Running it from a file

1. Copy `index.html` to any folder on your computer.
2. Open it in **Chrome or Edge**. Double-click the file (it works the same, just without the install option), or drag it into a browser window. You don't need a server or an internet connection.
3. Import photos: use **Import**, or drop files or whole folders onto the window.

Notes:
- Your data (photo copies, projects, templates and history) is stored in the browser's IndexedDB for **this browser profile and this file location**. If you move the HTML file to a different folder, Chrome treats it as the same `file://` origin, but other browsers may not. To be safe, use **Settings → Export full backup** before you move anything.
- If you'd rather serve it locally (for example, to share it over a home network to a tablet), run `python -m http.server` in the folder and open `http://<pc-ip>:8000/photo-studio.html`. Each origin has its own separate storage.
- On a phone or tablet, open the file from local storage or a local server. The layout switches to touch mode: the photo tray sits along the bottom and the properties panel slides up.

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | The built app (generated, don't edit by hand). |
| `src/` | Source parts: `00-i18n.js` (Arabic strings, English text is the key) … `10-app.js`, `style.css`, `body.html`. |
| `build.py` | `python3 build.py` joins `src/` into `index.html` and stamps a new cache version in `sw.js`. |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline service worker, install manifest and app icons. |
| `tests/` | Playwright scripts. Run with `PS_IMG=/path/to/test/images/ node tests/t1.js` (also t2, t3, t4). |

## Modules

| Module | What it does |
|---|---|
| Dashboard | Shows statistics, all modules, recent projects, recent print jobs and recently imported photos. |
| Photo Library | Imports files or folders, with folders, albums, tags, categories and favourites. Search, filter (format, orientation, date, size) and sort. Grid and list views, multi-select, rename and trash (with restore). Finds duplicates with a perceptual hash. Shows EXIF and ICC details and a zoomable preview. Can link to the original files (Chrome and Edge). |
| Photo Editor | Edits without touching the original: the edits are stored as a recipe and applied to it. Crop with aspect ratios (1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:7, 9:16, 16:9, custom). Rotate 90/180/270°, flip, resize with interpolation. Exposure, brightness, contrast, highlights, shadows, temperature, tint, saturation, sharpness, auto colour correction, grayscale, sepia and black & white. Red-eye removal, background colour replacement, undo/redo, before/after split view. Saves an edited copy or exports at high resolution. |
| Photo Printing (Print Studio) | Every paper size from the spec plus custom sizes, portrait or landscape. Paper type, borderless, margins, bleed, crop marks, cutting guides, gutter, background and DPI. Automatic layouts: 1/2/4/6/8/9/10/12/16 per page or any custom count, maximum fit for a fixed photo size (with rotation and mixed orientation), mixed-size patterns, or repeating one photo. Manual editing: drag from the tray, move, resize, rotate, duplicate, delete, align, distribute, lock, replace, reposition a photo inside its frame, borders, rounded corners, shadows, captions, text, shapes and calendars. Snap-to-grid and smart alignment guides, multiple pages, undo/redo, context menus and keyboard shortcuts. Warns about low resolution for each photo. |
| Passport & ID Studio | Sizes: 2×2 in, 35×45, 40×60, 30×40, 25×35, 33×48 mm, 4×6 cm and custom. Pan, zoom and straighten, with guides for the top of the head, chin, eye band, centre line and face oval. Background replacement (white, blue, red, grey or custom). Automatically fills a sheet on 10×15, 4×6 in, 13×18, A6, A5, A4 or Letter, with adjustable margin, gap and count, plus cutting guides and crop marks. Prints, exports a PDF or opens the sheet in the Print Studio. |
| Posts & Posters | Turns ordinary photos into social media posts, flyers and posters. Pick a size (Instagram square and 4:5, Story/Reels/Status 9:16, Facebook, X, YouTube thumbnail, A5/A4/A3 flyers, 50×70 cm poster), write a title, subtitle, extra line and badge, choose an accent colour and font, then pick one of 10 styles (title over photo, colour band, framed, quote, offer/sale, split, event, instant photo, several photos, minimal). The result opens in the Print Studio, fully editable. Social sizes export at exactly their pixel size (for example 1080 × 1350 px) when exported as JPG/PNG at 150 DPI. |
| Poster on A4 sheets | Prints one photo, or any Print Studio design (Project menu → Print as large poster), as a big poster split over several A4, A3, Letter, Legal or A5 sheets. Size it by number of sheets (columns × rows), by width, or as a standard poster (A2, A1, A0, 50×70, 60×90, 70×100 cm or custom). Orientation is chosen automatically to use the fewest sheets. Each sheet gets an overlap strip for gluing with a dashed alignment line, crop marks, and a label (A1, A2, B1… with its neighbours). An optional first page is an assembly guide with a numbered map and step-by-step instructions. Shows the effective photo resolution at the poster size. |
| Instagram splitter | Splits one photo into a seamless carousel (2–10 square or 4:5 slides) or a 3-column profile grid, and downloads the images as a ZIP, numbered in posting order. |
| Collage, Album, Calendar, Cards, Custom layouts | Template galleries and wizards. Albums get a cover, mixed page layouts, captions and page numbers. Calendars can be monthly or a full year, in English or Arabic, with editable dates and labels. Cards cover birthday, wedding, anniversary, congratulations, Eid, and a folded A4→A5 card. Custom products include posters, wall prints, photo strips, contact sheets, memory boards, certificates and invitations. |
| Templates Library | Built-in templates and your own. You can save, duplicate, edit, delete, and export or import them as JSON. |
| Projects | Autosave, open, rename, duplicate, delete, and export or import a project file (`.photostudio.json`, which can include the photos). The last session is restored on the next launch. |
| Print History | Every print, PDF and image export. |
| Settings | Language (English/Arabic RTL), light or dark theme, defaults, a DPI and size calculator, a printer calibration page, storage usage, full backup and restore, and the list of browser limitations. |

## Getting exact physical sizes when printing

Each page is laid out in millimetres and rendered at the chosen DPI (300 by default). When you print, the app sets the CSS page size to `@page { size: <W>mm <H>mm; margin: 0 }` and places each page image at its exact size in mm. **Print → Save as PDF** uses a PDF writer built into the app, so its pages have exactly the paper size you designed.

In the browser print dialog:
- Set **Scale** to *Default* or 100%. Don't use "Fit to printable area".
- Set **Margins** to *None*, and turn off headers and footers.
- Set **Paper size** to the same size as the design. If you're printing a 10×15 layout on A4 instead, choose "Print on paper: A4" with "Actual size" in the app's print dialog.

To check your printer, go to **Settings → Print calibration page**. The square it prints should measure exactly 100 × 100 mm.

## Honest limitations

- **Printer driver settings can't be controlled from a web page.** That includes choosing the printer, paper type, print quality, borderless mode, colour management/ICC and duplex. The app shows reminders, but you have to set these in the system print dialog or under the printer's *Preferences / More settings*. Borderless printing only works if the printer and paper support it.
- **TIFF:** Chrome, Edge and Firefox can't decode TIFF files on their own. The app includes a decoder for baseline TIFF (uncompressed, LZW, PackBits and Deflate, 8/16-bit). JPEG-compressed or tiled TIFFs, RAW and HEIC files are rejected with a message asking you to convert them to JPG.
- **Background replacement** in the editor and the ID studio works by selecting colours. There's no AI segmentation, so it runs offline, but it works best against a plain, evenly lit wall.
- **The ID photo guides** are generic. They are **not** an official compliance check, so check the issuing country's rules.
- **Colour:** everything works in sRGB. Embedded profiles such as Adobe RGB are detected and shown, and the browser converts them to sRGB.
- **Original file locations** are only kept in Chrome and Edge, through the File System Access API, when you use "Import & link originals" or import a folder. Browsers never expose full disk paths. Original files are never modified.
- **Storage** is per browser profile. Clearing site data deletes it. You can request persistent storage and export backups from Settings.
- **Very large prints at 600 DPI** (A3 and up) can hit the browser's canvas memory limits. Use 300 DPI for those.

## What was tested

These tests ran in headless Chromium 1440×900, in iPhone 13 emulation and (for the offline app) in Pixel 7 emulation over a local web server, using the Playwright scripts in `tests/`:
- Imported JPG, PNG, WEBP, BMP and TIFF files (uncompressed and LZW) in one batch. A re-saved copy of an existing photo was flagged as a duplicate.
- Generated A4 layouts: 4-up grid, maximum-fit 10×15 (2 per A4) and 9×13 (4 per A4). Generated 10×15 layouts.
- Built a 35×45 mm passport sheet: 6 on 10×15 and 30 on A4. Saved the ID photo at 600 DPI as 827×1063 px.
- Checked physical size. The built-in PDF writer produced a 10×15 page of 283.465 × 425.197 pt, which is exactly 100 × 150 mm. The print path rasterised at 254 DPI measured exactly 100.0 mm for the calibration square, at the correct 20/30 mm offset. Chrome's own print-to-PDF rounds the page size by up to about 0.2 mm, so printed photo sizes stay exact.
- Editing and exporting: an edited copy was saved (rotate, crop, adjustments, sharpening) and the original stayed unchanged. Crop UI, red-eye and before/after were also tested.
- Saving and reopening: closed the browser, relaunched it with the same profile, and confirmed photos, projects, print history and the last session were all restored.
- Applied all 25 built-in templates, plus the album wizard, every calendar style (English and Arabic) and the template and project JSON round trips.
- Mobile: a touch drag moved an element, and the properties sheet, library and passport studio rendered correctly.
- Offline app: the service worker took control, Chrome reported the manifest as installable with no errors, and the app reloaded and cold-started with the network switched off.
- Posts & Posters (`tests/t4.js`): all 10 styles × 10 sizes build and render; an Instagram 4:5 post renders at exactly 1080 × 1350 px; a post opens in the Print Studio; a gradient shape renders; "Resize design" makes an A4 copy with nothing off the page.
- Poster on A4 sheets: sheet counts for all three sizing modes, tiles cover the poster exactly, sampled pixels on each printed sheet match the same points of the full poster, the PDF has 9 pages of exactly A4, and an A3 Studio design becomes a 2 × 2 A4 poster at its real size.
- Instagram splitter: the ZIP opens with Python's `zipfile` and holds three 1080 × 1080 JPEGs.
- No console errors occurred across these runs.

**Not tested:** Microsoft Edge itself (it uses the same Chromium engine, but wasn't run here), Safari or Firefox, real mobile devices (including the actual install prompt on a phone), and output on a physical printer.
