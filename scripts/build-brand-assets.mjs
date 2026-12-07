#!/usr/bin/env node
/**
 * Regenerates every derived brand asset in `public/` from the official
 * CivicTech Journal files in `branding/`, so icons never drift from the source
 * artwork. The Open Graph image (`public/civictech-opengraph.png`) is supplied
 * artwork and is not generated here.
 *
 *   npm run brand:assets
 *
 * Renders with Playwright's Chromium. If it isn't installed
 * (`npx playwright install chromium`), set BRAND_BROWSER_CHANNEL=chrome to use
 * an installed Google Chrome instead.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BRANDING = path.join(root, 'branding');
const PUBLIC = path.join(root, 'public');

const SOURCE = {
  logoLightPng: 'civictech-journal_civictech-journal-logo-light-bacground.png',
  iconSvg: 'civictech-journal_civictech-journal-icon.svg',
  faviconSvg: 'civictech-journal_civictech-journal-favicon.svg',
};

const read = (name) => fs.readFileSync(path.join(BRANDING, name));
const dataUri = (name) => `data:image/svg+xml;base64,${read(name).toString('base64')}`;
const write = (rel, bytes) => {
  const out = path.join(PUBLIC, rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, bytes);
  console.log(`  public/${rel}  (${bytes.length.toLocaleString()} bytes)`);
};

/** A full-bleed tile with the artwork centred at `scale` of the tile's width. */
const tile = (src, { background, scale }) => `<!doctype html><html><head><style>
  html,body{margin:0;width:100vw;height:100vh;overflow:hidden;background:${background}}
  body{display:flex;align-items:center;justify-content:center}
  img{width:${scale * 100}vw;height:${scale * 100}vw;display:block}
</style></head><body><img src="${src}" alt=""></body></html>`;

/** Packs PNG images into one .ico file (PNG-compressed entries, supported by every current browser). */
function encodeIco(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  const entries = [];
  let offset = 6 + 16 * images.length;
  for (const { size, png } of images) {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2);
    entry.writeUInt8(0, 3);
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...images.map((i) => i.png)]);
}

const channel = process.env.BRAND_BROWSER_CHANNEL || undefined;
const browser = await chromium.launch(channel ? { channel } : {});
const page = await browser.newPage();

async function render(html, width, height, { transparent = false } = {}) {
  await page.setViewportSize({ width, height });
  await page.setContent(html, { waitUntil: 'networkidle' });
  return page.screenshot({ type: 'png', omitBackground: transparent, clip: { x: 0, y: 0, width, height } });
}

try {
  console.log('Building brand assets from branding/:');

  // Favicons: the official favicon artwork (white rounded tile), transparent outside the tile.
  const favicon = (size) => render(tile(dataUri(SOURCE.faviconSvg), { background: 'transparent', scale: 1 }), size, size, { transparent: true });
  write('favicon.svg', read(SOURCE.faviconSvg));
  write('favicon.ico', encodeIco([
    { size: 16, png: await favicon(16) },
    { size: 32, png: await favicon(32) },
    { size: 48, png: await favicon(48) },
  ]));
  write('favicon.png', await favicon(96));
  write('icon-192.png', await favicon(192));
  write('icon-512.png', await favicon(512));

  // Apple touch icon: opaque white tile (iOS rounds the corners itself).
  write('apple-touch-icon.png', await render(tile(dataUri(SOURCE.iconSvg), { background: '#fff', scale: 0.92 }), 180, 180));

  // Maskable icon: artwork kept inside the 80% safe zone so any launcher mask keeps it whole.
  write('icon-maskable-512.png', await render(tile(dataUri(SOURCE.iconSvg), { background: '#fff', scale: 0.72 }), 512, 512));

  // Logo for HTML pages the Worker renders directly (newsletter unsubscribe), byte-identical to the source.
  write('brand/civictech-journal-logo-light-background.png', read(SOURCE.logoLightPng));
} finally {
  await browser.close();
}
