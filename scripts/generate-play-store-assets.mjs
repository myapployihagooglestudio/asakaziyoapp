#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname || '.', '..');
const STORE_DIR = path.join(ROOT, 'store-assets');
const FEATURE_SRC = path.join(ROOT, 'src', 'assets', 'images', 'play_feature_graphic_1796059576764.jpg');
const ICON_SRC = path.join(ROOT, 'public', 'pwa-512x512.png');

fs.mkdirSync(STORE_DIR, { recursive: true });

async function generateAssets() {
  // 1. Exact 512x512 Google Play Store App Icon (PNG, 32-bit, crisp)
  const outIcon = path.join(STORE_DIR, 'play-store-icon-512x512.png');
  await sharp(ICON_SRC)
    .resize(512, 512, { fit: 'cover' })
    .png({ compressionLevel: 9, palette: false })
    .toFile(outIcon);

  // 2. Exact 1024x500 Google Play Store Feature Graphic (PNG, editorial typography overlay)
  const outFeature = path.join(STORE_DIR, 'feature-graphic-1024x500.png');
  const titleSvg = Buffer.from(`
    <svg width="1024" height="500" viewBox="0 0 1024 500" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="topScrim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#041510" stop-opacity="0.72" />
          <stop offset="48%" stop-color="#041510" stop-opacity="0.28" />
          <stop offset="100%" stop-color="#041510" stop-opacity="0.10" />
        </linearGradient>
        <linearGradient id="goldText" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#DFBD69" />
          <stop offset="50%" stop-color="#F7E5B0" />
          <stop offset="100%" stop-color="#C8A85E" />
        </linearGradient>
      </defs>
      <rect width="1024" height="500" fill="url(#topScrim)" />
      <text x="512" y="102" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="60" font-weight="700" letter-spacing="6" fill="url(#goldText)">ASAKA ZIYO</text>
      <line x1="392" y1="122" x2="632" y2="122" stroke="#C8A85E" stroke-opacity="0.65" stroke-width="1.5" />
      <text x="512" y="156" text-anchor="middle" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-size="21" font-weight="600" letter-spacing="1.5" fill="#F7F4EC" fill-opacity="0.95">Qurʼoni Karim · Namoz Vaqtlari · Hadis · Media</text>
    </svg>
  `);

  await sharp(FEATURE_SRC)
    .resize(1024, 500, { fit: 'cover', position: 'center' })
    .composite([{ input: titleSvg, top: 0, left: 0 }])
    .png({ compressionLevel: 9, palette: false })
    .toFile(outFeature);

  const iconMeta = await sharp(outIcon).metadata();
  const featureMeta = await sharp(outFeature).metadata();

  console.log(
    JSON.stringify(
      {
        icon: {
          path: 'store-assets/play-store-icon-512x512.png',
          width: iconMeta.width,
          height: iconMeta.height,
          format: iconMeta.format,
          bytes: fs.statSync(outIcon).size,
        },
        featureGraphic: {
          path: 'store-assets/feature-graphic-1024x500.png',
          width: featureMeta.width,
          height: featureMeta.height,
          format: featureMeta.format,
          bytes: fs.statSync(outFeature).size,
        },
      },
      null,
      2
    )
  );
}

generateAssets().catch((err) => {
  console.error('Failed to generate Play Store assets:', err);
  process.exit(1);
});
