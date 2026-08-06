// Gera os ícones PNG do PWA (192, 512, maskable, apple-touch) e o favicon SVG.
// Não usa nenhuma dependência externa: escreve PNGs válidos com zlib do Node.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const iconsDir = join(root, 'public', 'icons');
mkdirSync(iconsDir, { recursive: true });

/* ------------------------------ PNG encoder ------------------------------ */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}

function encodePNG(size, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filtro "none"
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* -------------------------------- geometria ------------------------------ */
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a, b, t) => a + (b - a) * t;

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function roundRectSDF(px, py, hw, hh, r) {
  const qx = Math.abs(px) - hw + r;
  const qy = Math.abs(py) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

/* --------------------------------- desenho ------------------------------- */
const SS = 4; // supersampling

/**
 * Desenha o ícone: fundo verde com gradiente, moeda branca e "check".
 * @param {number} S tamanho final em px
 * @param {{maskable?: boolean}} opts maskable = fundo sem cantos arredondados
 */
function drawIcon(S, { maskable = false } = {}) {
  const W = S * SS;
  const c = S / 2;
  const scale = maskable ? 0.62 : 1;
  const coinR = 0.31 * S * scale;
  const stroke = 0.06 * S * scale;

  // pontos do "check" (relativos ao centro)
  const p1 = [c - 0.175 * S * scale, c + 0.04 * S * scale];
  const p2 = [c - 0.035 * S * scale, c + 0.17 * S * scale];
  const p3 = [c + 0.19 * S * scale, c - 0.145 * S * scale];

  const rgba = Buffer.alloc(S * S * 4);
  const n = SS * SS;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      let r = 0,
        g = 0,
        b = 0,
        a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const fx = x + (sx + 0.5) / SS;
          const fy = y + (sy + 0.5) / SS;

          let bgA;
          if (maskable) {
            bgA = 1;
          } else {
            bgA = clamp01(0.5 - roundRectSDF(fx - c, fy - c, c - 0.5, c - 0.5, 0.22 * S));
          }
          if (bgA <= 0) continue;

          const t = clamp01(fy / S);
          const bgCol = [lerp(52, 5, t), lerp(211, 150, t), lerp(153, 105, t)];
          let col = bgCol;
          let al = bgA;

          // moeda branca
          const coinA = clamp01(coinR - Math.hypot(fx - c, fy - c) + 0.5);
          if (coinA > 0) {
            col = [255, 255, 255];
            al = Math.max(al, coinA);
          }
          // check verde
          const d = Math.min(
            segDist(fx, fy, p1[0], p1[1], p2[0], p2[1]),
            segDist(fx, fy, p2[0], p2[1], p3[0], p3[1]),
          );
          const chkA = clamp01(stroke / 2 - d + 0.5);
          if (chkA > 0) {
            col = [5, 150, 105];
            al = Math.max(al, chkA);
          }

          r += col[0];
          g += col[1];
          b += col[2];
          a += 255 * al;
        }
      }
      const aa = a / n;
      if (aa <= 0) continue;
      const i = (y * S + x) * 4;
      rgba[i] = Math.round(r / n);
      rgba[i + 1] = Math.round(g / n);
      rgba[i + 2] = Math.round(b / n);
      rgba[i + 3] = Math.min(255, Math.round(aa));
    }
  }
  return rgba;
}

/* -------------------------------- ICO ------------------------------------ */
// favicon.ico (32x32) — evita o 404 automático de /favicon.ico no navegador
function encodeICO(size, rgba) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reservado
  header.writeUInt16LE(1, 2); // tipo: ícone
  header.writeUInt16LE(1, 4); // quantidade
  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0; // paleta
  entry[3] = 0; // reservado
  entry.writeUInt16LE(1, 4); // planos de cor
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(40 + size * size * 4, 8); // tamanho dos dados
  entry.writeUInt32LE(22, 12); // offset
  const info = Buffer.alloc(40);
  info.writeInt32LE(size, 0);
  info.writeInt32LE(size * 2, 4); // altura em dobro (AND mask)
  info.writeUInt16LE(1, 8);
  info.writeUInt16LE(32, 10);
  info.writeUInt32LE(0, 14); // sem compressão
  info.writeUInt32LE(size * size * 4, 18);
  info.writeInt32LE(0, 22);
  info.writeInt32LE(0, 26);
  info.writeUInt32LE(0, 30);
  info.writeUInt32LE(0, 34);
  const pixels = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      const dst = ((size - 1 - y) * size + x) * 4; // ICO é de baixo para cima
      pixels[dst] = rgba[src + 2]; // BGR
      pixels[dst + 1] = rgba[src + 1];
      pixels[dst + 2] = rgba[src];
      pixels[dst + 3] = rgba[src + 3];
    }
  }
  return Buffer.concat([header, entry, info, pixels]);
}

/* ------------------------------- arquivos -------------------------------- */
writeFileSync(join(iconsDir, 'pwa-192x192.png'), encodePNG(192, drawIcon(192)));
writeFileSync(join(root, 'public', 'favicon.ico'), encodeICO(32, drawIcon(32)));
writeFileSync(join(iconsDir, 'pwa-512x512.png'), encodePNG(512, drawIcon(512)));
writeFileSync(join(iconsDir, 'maskable-512x512.png'), encodePNG(512, drawIcon(512, { maskable: true })));
writeFileSync(
  join(root, 'public', 'apple-touch-icon.png'),
  encodePNG(180, drawIcon(180, { maskable: true })),
);

writeFileSync(
  join(root, 'public', 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#34d399"/>
      <stop offset="1" stop-color="#059669"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#g)"/>
  <circle cx="256" cy="256" r="158" fill="#fff"/>
  <path d="M174 262 L232 316 L344 196" stroke="#059669" stroke-width="32" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
</svg>
`,
);

console.log('Ícones gerados em public/ 🎨');
