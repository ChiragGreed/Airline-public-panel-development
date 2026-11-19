const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;

export function appPath(path: string): string {
  return `${baseUrl}${path.replace(/^\/+/, '')}`;
}

/** Calling App API and signaling routes are mounted at the origin root. */
export function apiPath(path: string): string {
  return `/${path.replace(/^\/+/, '')}`;
}

export function appRoute(pathname = window.location.pathname): string {
  const prefix = baseUrl === '/' ? '' : baseUrl.slice(0, -1);
  const hasPrefix = prefix && (pathname === prefix || pathname.startsWith(`${prefix}/`));
  const route = hasPrefix ? pathname.slice(prefix.length) : pathname;
  const normalized = route ? route.replace(/\/+$/, '') || '/' : '/';
  if (/^\/[^/]+\/receiver$/i.test(normalized)) return '/receiver';
  return /^\/(?:[^/]+\/)?videoCall\/Inline\/[^/]+(?:\/[^/]+)?$/i.test(normalized) ? '/inline' : normalized;
}

export function workspaceRoute(pathname = window.location.pathname): string {
  const route = appRoute(pathname);
  return route === '/inline' || route === '/receiver' ? '/' : route;
}

export function legacyInlineCallId(pathname = window.location.pathname): string | undefined {
  return pathname.match(/\/videoCall\/Inline\/(\d{1,20})(?:\/[^/]+)?\/?$/i)?.[1];
}

export function legacyInlineClientAddress(pathname = window.location.pathname): string | undefined {
  const value = pathname.match(/\/videoCall\/Inline\/\d{1,20}\/((?:\d{1,3}\.){3}\d{1,3})\/?$/i)?.[1];
  if (!value) return undefined;
  const octets = value.split('.').map(Number);
  return octets.every(octet => Number.isInteger(octet) && octet >= 0 && octet <= 255) ? value : undefined;
}
