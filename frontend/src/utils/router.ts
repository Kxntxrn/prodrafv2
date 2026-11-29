export type AppRoute =
  | { page: 'login' }
  | { page: 'inventory' }
  | { page: 'item-detail'; itemId: string; unitId?: string }
  | { page: 'my-borrowings' }
  | { page: 'admin' };

export function parseHashRoute(hash = window.location.hash): AppRoute {
  const raw = hash.replace(/^#/, '') || '/';
  const [path, queryString = ''] = raw.split('?');
  if (path === '/login') return { page: 'login' };
  if (path === '/my-borrowings') return { page: 'my-borrowings' };
  if (path === '/admin') return { page: 'admin' };
  if (path.startsWith('/items/')) {
    const itemId = decodeURIComponent(path.slice('/items/'.length));
    const params = new URLSearchParams(queryString);
    const unitId = params.get('unit') || undefined;
    if (itemId) return { page: 'item-detail', itemId, unitId };
  }
  return { page: 'inventory' };
}

export function routeToHash(route: AppRoute): string {
  switch (route.page) {
    case 'login':
      return '#/login';
    case 'inventory':
      return '#/inventory';
    case 'item-detail': {
      const base = `#/items/${encodeURIComponent(route.itemId)}`;
      return route.unitId ? `${base}?unit=${encodeURIComponent(route.unitId)}` : base;
    }
    case 'my-borrowings':
      return '#/my-borrowings';
    case 'admin':
      return '#/admin';
  }
}

export function navigateTo(route: AppRoute): void {
  const nextHash = routeToHash(route);
  if (window.location.hash !== nextHash) {
    window.location.hash = nextHash;
  }
}
