// SPDX-License-Identifier: MPL-2.0
import { build } from 'esbuild';
import { copyFile, mkdir } from 'node:fs/promises';
import { basename } from 'node:path';

const out = 'dist/site';
await mkdir(out, { recursive: true });
const files = [
  'site/index.html',
  'site/preview.mp4',
  'src/assets/folio-mark.svg',
  'src/assets/alpine-folder.webp',
  'src/assets/valley.webp',
  'src/assets/folio.webp',
  'docs/workspace.png',
  'docs/cards.png',
  'docs/draft.png',
  'docs/quick.png',
  'LICENSE',
  'BRANDING.md',
  'NOTICE.txt',
  'ThirdPartyNotices.txt',
];
await Promise.all(files.map((file) => copyFile(file, out + '/' + basename(file))));
await build({
  entryPoints: ['site/main.tsx', 'site/style.css'],
  outdir: out,
  bundle: true,
  minify: true,
  target: 'es2020',
  legalComments: 'eof',
  define: { 'process.env.NODE_ENV': '"production"' },
});
console.log('Folio website: dist/site/index.html');
