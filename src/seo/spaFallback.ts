export const SPA_PARAM = 'spa';

export const PRIVATE_ROUTE_PATTERNS = [
  '^/(?:character|spellbooks|plans|bastions|dm/tables)/[^/]+/?$',
  '^/print/.+',
  '^/wiki/.+',
  '^/compendium/[^/]+/(?:[^/]+/)?hb-[^/]+/?$',
];

function splitLocale(pathname: string): { prefix: string; rest: string } {
  const prefix = /^\/pl(?=\/|$)/.test(pathname) ? '/pl' : '';
  return { prefix, rest: pathname.slice(prefix.length) || '/' };
}

export function isPrivateRoute(pathname: string): boolean {
  const { rest } = splitLocale(pathname);
  return PRIVATE_ROUTE_PATTERNS.some((pattern) => new RegExp(pattern).test(rest));
}

export function restoreSpaRoute(
  location: Pick<Location, 'search' | 'origin'>,
  history: Pick<History, 'replaceState' | 'state'>,
): void {
  const target = new URLSearchParams(location.search).get(SPA_PARAM);
  if (!target?.startsWith('/') || target.startsWith('//')) return;
  const url = new URL(target, location.origin);
  if (url.origin !== location.origin || !isPrivateRoute(url.pathname)) return;
  history.replaceState(history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

export interface LocalizedNotFound {
  title: string;
  message: string;
  backLink: string;
}

export function spaFallbackScript(polish?: LocalizedNotFound): string {
  return `(function (routes, polish) {
  var path = location.pathname;
  var locale = /^\\/pl(?=\\/|$)/.test(path) ? '/pl' : '';
  var rest = path.slice(locale.length) || '/';
  for (var i = 0; i < routes.length; i++) {
    if (new RegExp(routes[i]).test(rest)) {
      location.replace(
        locale + '/?${SPA_PARAM}=' + encodeURIComponent(path + location.search + location.hash),
      );
      return;
    }
  }
  if (!locale || !polish) return;
  document.documentElement.lang = 'pl';
  document.title = polish.title + ' - Fumble';
  document.addEventListener('DOMContentLoaded', function () {
    var texts = document.querySelectorAll('[data-not-found]');
    for (var j = 0; j < texts.length; j++)
      texts[j].textContent = polish[texts[j].getAttribute('data-not-found')];
    var links = document.querySelectorAll('[data-not-found-home]');
    for (var k = 0; k < links.length; k++) links[k].setAttribute('href', '/pl/');
  });
})(${JSON.stringify(PRIVATE_ROUTE_PATTERNS)}, ${JSON.stringify(polish ?? null)});
`;
}
