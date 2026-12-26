import '../../src/i18n/allDictionaries';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LOCALE } from '../../src/i18n/locales';
import { removeScriptElements } from '../../src/seo/removeScriptElements';
import { spaFallbackScript } from '../../src/seo/spaFallback';
import { buttonClass } from '../../src/features/ui/styles';
import { translate } from '../../src/i18n/translate';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const DIST = join(ROOT, 'dist');

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

let html = readFileSync(join(DIST, 'index.html'), 'utf8');
const title = translate(DEFAULT_LOCALE, 'notFound.title');
const message = translate(DEFAULT_LOCALE, 'notFound.message');
const backLink = translate(DEFAULT_LOCALE, 'notFound.backLink');
const appMount = '<div id="root"><div id="app-root" data-app-ready="false"></div>';

html = html
  .replace(/<title>.*?<\/title>/s, `<title>${escapeHtml(title)} - Fumble</title>`)
  .replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?\s*>/s,
    `<meta name="description" content="${escapeHtml(message)}" />`,
  )
  .replace(
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?\s*>/s,
    '<meta name="robots" content="noindex, nofollow" />',
  )
  .replace(/\s*<link\s+rel="canonical"[^>]*\/?\s*>/g, '')
  .replace(/\s*<link\s+rel="alternate"[^>]*\/?\s*>/g, '')
  .replace(/<main id="prerendered-content"[\s\S]*?<\/main>/, '')
  .replace(
    appMount,
    `${appMount}<main id="prerendered-content" data-prerendered="true"><div class="page-shell flex min-h-dvh flex-col items-center justify-center gap-4 text-center"><a href="/" data-not-found-home class="font-display text-2xl font-bold text-ink-50">Fumble</a><p class="font-display text-6xl font-bold text-ember-400">404</p><h1 class="page-title" data-not-found="title">${escapeHtml(title)}</h1><p class="text-ink-200" data-not-found="message">${escapeHtml(message)}</p><a href="/" data-not-found-home data-not-found="backLink" class="${buttonClass({ variant: 'primary' })}">${escapeHtml(backLink)}</a></div></main>`,
  );

writeFileSync(
  join(DIST, 'spa-fallback.js'),
  spaFallbackScript({
    title: translate('pl', 'notFound.title'),
    message: translate('pl', 'notFound.message'),
    backLink: translate('pl', 'notFound.backLink'),
  }),
);
writeFileSync(
  join(DIST, '404.html'),
  removeScriptElements(html).replace(
    '</head>',
    '    <script src="/theme.js"></script>\n    <script src="/spa-fallback.js"></script>\n  </head>',
  ),
);
