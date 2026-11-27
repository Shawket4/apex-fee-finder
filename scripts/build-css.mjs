// Builds dist/style.css: Leaflet's CSS, then ours, both scoped to the finder root.
//
// src/style.css is written inside `.apex-fee-finder { … }` (CSS nesting) and
// Leaflet's stylesheet is wrapped the same way here; lightningcss flattens the
// nesting for the target browsers, so every selector in the output starts
// with `.apex-fee-finder`. Leaflet goes first so our theming of its controls
// wins ties (rules are otherwise equal in specificity).
//
// Leaflet rules that point at its image files (layers control, default marker
// icon, old-IE VML) are dropped: the finder uses none of them, and a url() to
// a file this package does not ship would break a host's bundler.
//
// Deterministic: same lightningcss + leaflet versions (both pinned exactly in
// devDependencies) give the same bytes, which `npm run check:dist` relies on.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { transform } from 'lightningcss';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const leafletPkg = require('leaflet/package.json');
const leafletCss = fs.readFileSync(require.resolve('leaflet/dist/leaflet.css'), 'utf8');
const ours = fs.readFileSync(path.join(root, 'src/style.css'), 'utf8');

/** Remove every top-level rule whose block mentions url(…). */
function dropUrlRules(css) {
  const noComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  let i = 0;
  while (i < noComments.length) {
    const open = noComments.indexOf('{', i);
    if (open < 0) {
      out.push(noComments.slice(i));
      break;
    }
    // Find the matching close brace (handles one level of nesting, e.g. @media).
    let depth = 0;
    let j = open;
    for (; j < noComments.length; j++) {
      if (noComments[j] === '{') depth++;
      else if (noComments[j] === '}' && --depth === 0) break;
    }
    const rule = noComments.slice(i, j + 1);
    const prelude = noComments.slice(i, open).trim();
    if (prelude.startsWith('@media')) {
      const inner = dropUrlRules(noComments.slice(open + 1, j));
      out.push(`${noComments.slice(i, open)}{${inner}}`);
    } else if (!/url\(/.test(rule)) {
      out.push(rule);
    }
    i = j + 1;
  }
  return out.join('');
}

const scopedLeaflet = `.apex-fee-finder {\n${dropUrlRules(leafletCss)}\n}\n`;

const input =
  `/*! Leaflet ${leafletPkg.version} CSS (c) Volodymyr Agafonkin, BSD-2-Clause, https://leafletjs.com; scoped to .apex-fee-finder */\n` +
  scopedLeaflet +
  `/*! apex-fee-finder: everything below is scoped to .apex-fee-finder */\n` +
  ours;

const targets = {
  // Container queries are the floor: Chrome/Edge 105, Safari 16, Firefox 110.
  chrome: 105 << 16,
  edge: 105 << 16,
  safari: 16 << 16,
  ios_saf: 16 << 16,
  firefox: 110 << 16,
};

const { code, warnings } = transform({
  filename: 'style.css',
  code: Buffer.from(input),
  targets,
  minify: false,
  errorRecovery: false,
});
for (const w of warnings) console.warn(`build-css: ${w.message} (${w.loc?.line}:${w.loc?.column})`);

const css = code.toString();
// Guard the promise the package makes: nothing outside the root.
const bad = [];
const ruleRe = /(^|[{}])\s*([^\s{}@][^{}]*)\{/g;
const bare = css.replace(/\/\*[\s\S]*?\*\//g, '');
for (let m = ruleRe.exec(bare); m; m = ruleRe.exec(bare)) {
  const prelude = m[2].trim();
  if (!prelude || /^(from|to|\d+%)(\s*,\s*(from|to|\d+%))*$/.test(prelude)) continue; // keyframe steps
  for (const sel of prelude.split(',')) {
    if (!sel.trim().startsWith('.apex-fee-finder')) bad.push(sel.trim());
  }
}
if (bad.length) {
  console.error(`build-css: unscoped selectors:\n  ${bad.join('\n  ')}`);
  process.exit(1);
}
if (/url\(/.test(css)) {
  console.error('build-css: a url() survived; the package ships no assets');
  process.exit(1);
}

fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/style.css'), css);
console.log(`build-css: dist/style.css (${(css.length / 1024).toFixed(1)} KiB)`);
