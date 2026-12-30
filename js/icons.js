'use strict';
/* 화면에서 쓰는 그림. 모두 직접 그린 SVG라 외부 아이콘 파일이 필요 없다. */

const LINES = { // 16x16 선 아이콘
  back: 'M13 8H3M7 4 3 8l4 4', forward: 'M3 8h10M9 4l4 4-4 4', up: 'M8 13V3M4 7l4-4 4 4', refresh: 'M13 8a5 5 0 1 1-1.5-3.6M13 2.5V5h-2.5',
  search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.3 10.3l3.2 3.2', plus: 'M8 3v10M3 8h10', x: 'm4 4 8 8M12 4l-8 8',
  min: 'M3.5 8h9', max: 'M4 4h8v8H4z', down: 'm4.5 6.5 3.5 3.5 3.5-3.5', right: 'm6.5 4.5 3.500 3.500-3.500 3.500',
  cut: 'M4.500 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM11.500 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM5.700 10.400 11 2M10.300 10.400 5 2',
  copy: 'M5.500 5.500v-2a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-2M3.500 5.500h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z',
  paste: 'M5.500 3H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1.500M5.500 2h5v2.500h-5z',
  rename: 'M8 4.500H3a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1h5M11 4.500h2a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-2M9.500 2.500v11M8 2.500h3M8 13.500h3',
  share: 'M9 3h4v4M13 3 7.500 8.500M11 9v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h3',
  trash: 'M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.6 8a1 1 0 0 0 1 .9h3.800a1 1 0 0 0 1-.9l.6-8M6.800 7v4M9.200 7v4',
  sort: 'M5 3v10M2.800 5.200 5 3l2.200 2.200M11 13V3M8.800 10.800 11 13l2.200-2.200', list: 'M3 4h10M3 8h10M3 12h10', dots: 'M3.500 8h.01M8 8h.01M12.500 8h.01',
  home: 'M2.500 7.500 8 2.800l5.500 4.700M4 6.500V13h3V9.500h2V13h3V6.500', picture: 'M2.500 3h11v10h-11zM2.500 11 6 7.500l3 3 1.500-1.500 3 3M10.500 5.800h.01',
  pc: 'M2 3h12v8H2zM6 13.500h4M8 11v2.500', download: 'M8 2.500V10M4.800 7 8 10.200 11.200 7M3 13h10', doc: 'M4 2h5l3 3v9H4zM9 2v3h3',
  net: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2zM2 8h12M8 2c2 1.800 2.600 4 2.600 6S10 12.200 8 14c-2-1.800-2.600-4-2.600-6S6 3.800 8 2z',
  undo: 'M6 3 3 6l3 3M3 6h6.500a3.500 3.500 0 0 1 0 7H7', reset: 'M3 8a5 5 0 1 0 1.600-3.700M3 2.800v3h3', play: 'M5.500 3.500v9l7-4.500z', pause: 'M5.500 3.500v9M10.500 3.500v9',
  check: 'm3.500 8.500 3 3 6-6.700', bulb: 'M6 12.500h4M6.500 14.300h3M8 1.800a4.300 4.300 0 0 0-2.600 7.700c.6.5.8.9.8 1.500h3.600c0-.6.2-1 .8-1.500A4.300 4.300 0 0 0 8 1.800z',
  files: 'M5.500 4.500v-2H10l3 3v6h-2.500M3 4.500h4.500l3 3v6H3z', branch: 'M5 5v6M5 5a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM5 14a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM11 6.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM11 6.500c0 2.500-3 2.500-6 3.700',
  debug: 'm5 3.500 7.500 4.500L5 12.500z', blocks: 'M3 8.500h4.500V13H3zM7.500 8.500H12V13H7.500zM3 4h4.500v4.500H3zM9.500 2.500H14V7H9.500z',
  user: 'M8 8.500a2.700 2.700 0 1 0 0-5.400 2.700 2.700 0 0 0 0 5.400zM3 13.700c.6-2.300 2.600-3.500 5-3.500s4.400 1.200 5 3.500',
  gear: 'M8 5.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400zM8 2v1.800M8 12.200V14M2 8h1.800M12.200 8H14M3.800 3.800 5 5M11 11l1.200 1.200M12.200 3.800 11 5M5 11l-1.200 1.200',
  server: 'M3 3h10v4H3zM3 9h10v4H3zM5.200 5h.01M5.200 11h.01', tab: 'M2.500 4H9M2.500 4v8.500h11V8M12 2v4M10 4h4', lock: 'M4.500 7.500h7v6h-7zM6 7.500V5.200a2 2 0 0 1 4 0v2.300',
  wifi: 'M2 6.500c3.500-3 8.500-3 12 0M4.200 8.900c2.200-1.900 5.400-1.900 7.600 0M6.400 11.200c1-.8 2.200-.8 3.200 0M8 13.200h.01', sound: 'M3 6.500v3h2.200L8.500 12V4L5.200 6.500zM10.800 6a3 3 0 0 1 0 4M12.500 4.500a5.200 5.200 0 0 1 0 7',
  power: 'M8 2.500v5M5 4.300a5 5 0 1 0 6 0', split: 'M2.500 3h11v10h-11zM8 3v10', key: 'M5.500 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM7.300 8.300 13 2.600M11 4.600l1.700 1.700',
  panel: 'M2.500 3h11v10h-11zM6 3v10', motion: 'M2.500 11c2-6 4-6 5.500-3s3.500 3 5.500-3M12 9.500a1.500 1.500 0 1 0 0 .01', bell: 'M4 11.500V7.500a4 4 0 0 1 8 0v4zM3 11.500h10M7 13.500h2', screen: 'M2 3h12v10H2zM4.500 6l2 2-2 2M8 10h3',
};
const icon = (name, size = 16) => `<svg class="i i-${name}" width="${size}" height="${size}" viewBox="0 0 16 16" aria-hidden="true"><path d="${LINES[name]}"/></svg>`;
const art = (id, w = 20, h = w) => `<svg class="art art-${id}" width="${w}" height="${h}" aria-hidden="true"><use href="#${id}"/></svg>`;

/* 파일 이름에 맞는 그림 */
const fileKind = (name) => {
  const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
  return { log: 'log', csv: 'csv', sh: 'sh', py: 'py', md: 'md', jpg: 'img', png: 'img', pdf: 'pdf', zip: 'zip', db: 'db', conf: 'conf' }[ext] || 'txt';
};
const fileArt = (name, dir, size = 20) => {
  if (dir) return art('folder', size);
  const kind = fileKind(name);
  return `<span class="fk fk-${kind}">${art(kind === 'img' ? 'image' : 'file', size)}</span>`;
};

const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
<defs>
  <linearGradient id="g-back" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#F2B632"/><stop offset="1" stop-color="#DC9412"/></linearGradient>
  <linearGradient id="g-front" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="#FFE08A"/><stop offset="1" stop-color="#FFC53A"/></linearGradient>
  <linearGradient id="g-sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#8CC8FF"/><stop offset="1" stop-color="#D6ECFF"/></linearGradient>
  <linearGradient id="g-pen" x1="0" y1="0" x2=".6" y2="1"><stop stop-color="#4A3A5E"/><stop offset="1" stop-color="#1F1530"/></linearGradient>
  <linearGradient id="g-beak" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FFC145"/><stop offset="1" stop-color="#F28A1E"/></linearGradient>
  <linearGradient id="g-scarf" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#F26B3A"/><stop offset="1" stop-color="#DB4614"/></linearGradient>
  <linearGradient id="g-rack" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#5A5470"/><stop offset="1" stop-color="#36304A"/></linearGradient>
</defs>
<symbol id="folder" viewBox="0 0 20 20">
  <path d="M1.800 5.300c0-1.100.9-2 2-2h3.700c.5 0 1 .2 1.300.5l1.200 1.200h6.200c1.100 0 2 .9 2 2v2H1.800z" fill="url(#g-back)"/>
  <rect x="1.800" y="6.500" width="16.400" height="10.500" rx="1.900" fill="url(#g-front)"/>
  <path d="M3.700 6.900h12.600c.9 0 1.500.6 1.500 1.500" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width=".7"/>
</symbol>
<symbol id="notepad" viewBox="0 0 20 20">
  <rect x="3" y="3.200" width="14" height="15" rx="2" fill="#f7fbff" stroke="#7fa9cf" stroke-width=".7"/>
  <path d="M3 5.200c0-1.100.9-2 2-2h10c1.100 0 2 .9 2 2v2.300H3z" fill="#2f9be6"/>
  <path d="M6 1.800v3M10 1.800v3M14 1.800v3" stroke="#1b5f99" stroke-width="1.300" stroke-linecap="round"/>
  <path d="M5.800 10.200h8.400M5.800 12.700h8.400M5.800 15.200h5" stroke="#8fb4d4" stroke-width="1" stroke-linecap="round"/>
</symbol>
<symbol id="file" viewBox="0 0 20 20">
  <path d="M5.500 1.900h6.200l4.300 4.300v10.400c0 .8-.7 1.500-1.500 1.500h-9c-.8 0-1.500-.7-1.500-1.500V3.400c0-.8.7-1.500 1.500-1.500z" fill="#fff" stroke="#A9B0BF" stroke-width=".8"/>
  <path d="M11.700 1.900v3.100c0 .7.500 1.200 1.200 1.200H16z" fill="#E3E7EF" stroke="#A9B0BF" stroke-width=".8" stroke-linejoin="round"/>
  <path d="M6.700 9.300h6.600M6.700 11.700h6.600M6.700 14.100h4.200" stroke="var(--fk, #8A93A5)" stroke-width="1.100" stroke-linecap="round"/>
</symbol>
<symbol id="image" viewBox="0 0 20 20">
  <rect x="2.500" y="3.500" width="15" height="13" rx="1.800" fill="url(#g-sky)" stroke="#8FA6C4" stroke-width=".8"/>
  <circle cx="13.600" cy="7.200" r="1.500" fill="#FFD35C"/><path d="m3 15.500 4.300-5 3 3.300 2.200-2 4.500 3.900c-.2.500-.7.800-1.300.8H4.200c-.6 0-1-.4-1.200-1z" fill="#3E8E63"/>
</symbol>
<symbol id="penguin" viewBox="0 0 48 52">
  <ellipse cx="24" cy="49.600" rx="13" ry="2" fill="#1d1b26" opacity=".18"/>
  <g fill="url(#g-beak)"><ellipse cx="17.300" cy="47.300" rx="5.600" ry="2.700"/><ellipse cx="30.700" cy="47.300" rx="5.600" ry="2.700"/></g>
  <path class="wing wl" d="M9.800 25.500C6 28.500 3.400 33.400 3.600 38c.1 1.600 1.700 2 2.800.9 2.300-2.300 4.300-5 5.200-8.300z" fill="#2A1E3C"/>
  <path class="wing wr" d="M38.200 25.500c3.800 3 6.400 7.900 6.200 12.500-.1 1.600-1.700 2-2.800.9-2.300-2.300-4.300-5-5.200-8.300z" fill="#2A1E3C"/>
  <path d="M24 2.500c9.200 0 14.200 6.400 14.200 15 0 5.200 2.600 9.300 2.600 16C40.800 42.600 33.700 47 24 47S7.200 42.600 7.200 33.500c0-6.700 2.600-10.800 2.600-16 0-8.600 5-15 14.200-15z" fill="url(#g-pen)"/>
  <path d="M24 23c7.300 0 11.300 5 11.300 11.300 0 6.400-4.500 10.200-11.300 10.200s-11.300-3.800-11.300-10.200C12.700 28 16.700 23 24 23z" fill="#fff"/>
  <path d="M24 12.800c1.700-2.900 4.200-4.200 6.500-3.800 3.200.5 4.900 3.700 4.300 7.500-.8 4.500-5 7.300-10.800 7.300s-10-2.800-10.800-7.300c-.6-3.800 1.100-7 4.300-7.500 2.300-.4 4.800.9 6.500 3.800z" fill="#fff"/>
  <g class="eyes"><circle cx="18.800" cy="15.300" r="2.100" fill="#1d1b26"/><circle cx="29.200" cy="15.300" r="2.100" fill="#1d1b26"/><circle cx="19.500" cy="14.500" r=".7" fill="#fff"/><circle cx="29.900" cy="14.500" r=".7" fill="#fff"/></g>
  <circle cx="15.200" cy="19" r="1.700" fill="#FFB3A1" opacity=".75"/><circle cx="32.800" cy="19" r="1.700" fill="#FFB3A1" opacity=".75"/>
  <path d="M24 16.800c2.300 0 3.900.9 3.900 2 0 1.500-2.200 3.100-3.900 3.100s-3.900-1.600-3.900-3.100c0-1.100 1.600-2 3.900-2z" fill="url(#g-beak)"/>
  <path d="M10 23.800c3.900 2.700 8.700 4 14 4s10.100-1.300 14-4l1 3.500c-4.100 3-9.300 4.500-15 4.500s-10.900-1.500-15-4.500z" fill="url(#g-scarf)"/>
  <path d="m30.500 30.300 5.300-1.500 1.300 7.600c-1.600.9-3.300 1.300-5 1.400z" fill="#C93F12"/>
</symbol>
<symbol id="rack" viewBox="0 0 48 52">
  <ellipse cx="24" cy="49" rx="18" ry="2.400" fill="#1d1b26" opacity=".16"/>
  <g><rect x="6" y="5" width="36" height="13" rx="3" fill="url(#g-rack)"/><rect x="6" y="20" width="36" height="13" rx="3" fill="url(#g-rack)"/><rect x="6" y="35" width="36" height="13" rx="3" fill="url(#g-rack)"/></g>
  <g fill="var(--led, #59D98E)"><circle cx="12" cy="11.500" r="1.800"/><circle cx="12" cy="26.500" r="1.800"/><circle cx="12" cy="41.500" r="1.800"/></g>
  <g stroke="#8F88A8" stroke-width="1.600" stroke-linecap="round"><path d="M22 11.500h14M22 26.500h14M22 41.500h14"/></g>
</symbol>
<symbol id="laptop" viewBox="0 0 64 48">
  <ellipse cx="32" cy="45" rx="27" ry="2.200" fill="#1d1b26" opacity=".14"/>
  <rect x="11" y="5" width="42" height="30" rx="3.500" fill="#3A3448"/><rect x="14" y="8" width="36" height="24" rx="1.500" fill="#12101A"/>
  <path d="m19 15 4 4-4 4M26 24h8" fill="none" stroke="#7CE0A5" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M5 37h54l-3 5.500c-.4.700-1 1-1.800 1H9.800c-.8 0-1.400-.3-1.800-1z" fill="#C9C5D6"/><path d="M26 37h12l-1.200 2H27.200z" fill="#A5A0B8"/>
</symbol>
</svg>`;
