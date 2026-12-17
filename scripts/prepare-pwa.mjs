import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const indexPath = path.join(distDir, 'index.html');
const iconSrc = path.resolve('assets/icon.png');
const iconDest = path.join(distDir, 'icon-512.png');

if (!fs.existsSync(indexPath)) {
  console.error('dist/index.html not found. Run expo export --platform web first.');
  process.exit(1);
}

if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, iconDest);
}

const manifest = {
  name: 'MuscleMemory — Open-Source AI Trainer',
  short_name: 'MuscleMemory',
  description:
    'Open-source BYOK/BYOA AI Personal Trainer App — Meal tracking, posture & breathing video coaching, and persona-driven workout scheduling.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#0B0E14',
  theme_color: '#0B0E14',
  icons: [
    {
      src: './icon-512.png',
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any maskable',
    },
  ],
};

fs.writeFileSync(
  path.join(distDir, 'manifest.json'),
  JSON.stringify(manifest, null, 2),
  'utf8'
);

let html = fs.readFileSync(indexPath, 'utf8');

// Rewrite root-relative paths to relative paths so GitHub Pages /<repo>/ works cleanly
html = html.replace(/src="\/_expo\//g, 'src="./_expo/');
html = html.replace(/href="\/favicon\.ico"/g, 'href="./favicon.ico"');

// Enable edge-to-edge notch safe areas on iOS standalone PWA
html = html.replace(
  'shrink-to-fit=no"',
  'shrink-to-fit=no, viewport-fit=cover"'
);

// Inject iOS & Android PWA standalone tags
const pwaHeadTags = `
  <link rel="manifest" href="./manifest.json" />
  <link rel="apple-touch-icon" href="./icon-512.png" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="MuscleMemory" />
  <meta name="mobile-web-app-capable" content="yes" />
</head>`;

if (!html.includes('rel="manifest"')) {
  html = html.replace('</head>', pwaHeadTags);
}

fs.writeFileSync(indexPath, html, 'utf8');
fs.copyFileSync(indexPath, path.join(distDir, '404.html'));
console.log('PWA manifest, icons, and relative GitHub Pages paths prepared in dist/');
