// Roost logo mark: a little bird on a gradient tile. Pure SVG so it works in the client and in preview PNGs.
export function logo(size = 32, idp = 'lg') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
<defs><linearGradient id="${idp}-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c9cff"/><stop offset="1" stop-color="#5b5bf0"/></linearGradient>
<linearGradient id="${idp}-wing" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#dfe6ff"/><stop offset="1" stop-color="#a9b6f5"/></linearGradient></defs>
<rect width="64" height="64" rx="17" fill="url(#${idp}-bg)"/>
<path d="M13 38c0-9 7-15 15-15 4 0 6 1.5 8 1.5 3 0 5-2.6 8-2.6 3.5 0 5.5 2.4 5.5 5.2 0 4-3.3 5.4-5.6 7.2-2.2 1.800-3.200 5-8.400 7.200L21 51l3-7c-6-1-11-3.500-11-6z" fill="#fff"/>
<path d="M22 36c4-1 9 0 13 4-5 1-10 0-13-4z" fill="url(#${idp}-wing)"/>
<circle cx="42.500" cy="29" r="1.800" fill="#2a2f6e"/>
<path d="M49 29.500l6 2.200-6 2.200z" fill="#ffc53d"/>
</svg>`;
}
