// Draws the 1200x630 preview card (as a JPEG, ~10x smaller than PNG) in the player's own browser and uploads it, so the server never has to render
// images (Cloudflare's free Workers plan allows only ~10 ms of CPU per request, far too little for that).
// Only active when the page was served with <meta name="roost-previews">.
import { previewSVG } from '../shared/preview.js';
import { encodeState } from '../shared/core.js';
import { FONT_B64 } from './fontdata.js';

const meta = () => document.querySelector('meta[name="roost-previews"]');

export async function uploadPreview(st) {
  const m = meta();
  if (!m) return false;
  try {
    const face = `@font-face{font-family:'DejaVu Sans';font-weight:100 900;src:url(data:font/ttf;base64,${FONT_B64}) format('truetype')}`;
    const svg = previewSVG(st).replace(/^(<svg[^>]*>)/, `$1<style>${face}</style>`);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = 1200; c.height = 630;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 1200, 630);
    await new Promise((r) => setTimeout(r, 80));       // embedded fonts can land a beat late: draw again
    ctx.drawImage(img, 0, 0, 1200, 630);
    URL.revokeObjectURL(url);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) return false;
    const res = await fetch(`${m.content}/${st.g}/${encodeState(st)}`, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: blob });
    return res.ok;
  } catch {
    return false;                                      // sharing still works; the card just shows the generic image
  }
}
