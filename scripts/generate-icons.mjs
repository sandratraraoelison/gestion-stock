/**
 * Génère les icônes PWA (PNG) à partir d'un SVG simple.
 *   npm run icons
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const outDir = path.resolve('apps/web/public/icons');

const glyph = (scale = 1) => {
  const center = 256;
  const transform = `translate(${center} ${center}) scale(${scale}) translate(${-center} ${-center})`;
  return `
  <g transform="${transform}" fill="none" stroke="#ffffff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round">
    <path d="M256 132 L400 200 L256 268 L112 200 Z"/>
    <path d="M112 264 L256 332 L400 264"/>
    <path d="M112 328 L256 396 L400 328"/>
  </g>`;
};

const rounded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#0d9488"/>
  ${glyph(1)}
</svg>`;

const maskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#0d9488"/>
  ${glyph(0.72)}
</svg>`;

await mkdir(outDir, { recursive: true });
await sharp(Buffer.from(rounded)).resize(192, 192).png().toFile(path.join(outDir, 'icon-192.png'));
await sharp(Buffer.from(rounded)).resize(512, 512).png().toFile(path.join(outDir, 'icon-512.png'));
await sharp(Buffer.from(maskable)).resize(512, 512).png().toFile(path.join(outDir, 'icon-maskable-512.png'));
await sharp(Buffer.from(rounded)).resize(180, 180).png().toFile(path.join(outDir, 'apple-touch-icon.png'));
console.log('Icônes générées dans', outDir);
