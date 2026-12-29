// Client-side route parsing and navigation (design-spec §3.6, §6, §7.8).

export type FilterKind = 'all' | 'active' | 'completed' | 'failed';

export interface FilterCounts {
  all: string | number;
  active: string | number;
  completed: string | number;
  failed: string | number;
}

export type Route =
  | { name: 'downloads'; filter: FilterKind; addOpen: boolean }
  | { name: 'detail'; id: number; filter: FilterKind }
  | { name: 'locations' }
  | { name: 'settings' }
  | { name: 'share'; title: string; text: string; url: string }
  | { name: 'dev-components' };

function parseSearch(search: string): URLSearchParams {
  return new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
}

function normalizePath(pathname: string): string {
  if (pathname === '') return '/';
  if (pathname.length > 1 && pathname.endsWith('/')) {
    return pathname.replace(/\/+$/, '') || '/';
  }
  return pathname;
}

function parseFilter(search: string): FilterKind {
  const value = parseSearch(search).get('filter');
  if (value === 'active' || value === 'completed' || value === 'failed') return value;
  return 'all';
}

function parseId(segment: string): number | null {
  if (!/^[1-9][0-9]*$/.test(segment)) return null;
  const id = Number(segment);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function parseRoute(pathname: string, search: string): Route {
  const path = normalizePath(pathname);
  const filter = parseFilter(search);

  if (path === '/') {
    const params = parseSearch(search);
    return { name: 'downloads', filter, addOpen: params.get('add') === '1' };
  }
  if (path === '/dev/components') return { name: 'dev-components' };
  if (path === '/locations') return { name: 'locations' };
  if (path === '/settings') return { name: 'settings' };
  if (path === '/share') {
    const params = parseSearch(search);
    return {
      name: 'share',
      title: params.get('title') ?? '',
      text: params.get('text') ?? '',
      url: params.get('url') ?? '',
    };
  }
  if (path.startsWith('/downloads/')) {
    const rest = path.slice('/downloads/'.length);
    if (rest !== '' && !rest.includes('/')) {
      const id = parseId(rest);
      if (id !== null) return { name: 'detail', id, filter };
    }
  }
  return { name: 'downloads', filter: 'all', addOpen: false };
}

function currentSearch(): string {
  return typeof window === 'undefined' ? '' : window.location.search;
}

function currentPath(): string {
  return typeof window === 'undefined' ? '/' : window.location.pathname;
}

export class RouterStore {
  route = $state<Route>(parseRoute(currentPath(), currentSearch()));

  private listening = false;
  private readonly onPopState = () => {
    this.route = parseRoute(currentPath(), currentSearch());
  };

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('popstate', this.onPopState);
    this.listening = true;
  }

  navigate(to: string, opts: { replace?: boolean } = {}): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const anchor = document.createElement('a');
    anchor.href = to;
    if (anchor.origin !== window.location.origin) return;
    const next = parseRoute(anchor.pathname, anchor.search);
    const href = `${anchor.pathname}${anchor.search}${anchor.hash}`;
    try {
      if (opts.replace) window.history.replaceState(window.history.state, '', href);
      else window.history.pushState({}, '', href);
    } catch {
      // Ignore navigation failures in restricted environments.
    }
    this.route = next;
  }

  setFilter(filter: FilterKind): void {
    const current = this.route;
    if (current.name !== 'downloads' && current.name !== 'detail') return;
    this.route = { ...current, filter };
    if (typeof window === 'undefined') return;
    const params = parseSearch(window.location.search);
    if (filter === 'all') params.delete('filter');
    else params.set('filter', filter);
    const search = params.toString();
    const href = `${window.location.pathname}${search ? `?${search}` : ''}`;
    try {
      window.history.replaceState(window.history.state, '', href);
    } catch {
      // Ignore navigation failures in restricted environments.
    }
  }

  openAdd(): void {
    const current = this.route;
    if (current.name !== 'downloads' || current.addOpen) return;
    this.route = { ...current, addOpen: true };
    if (typeof window === 'undefined') return;
    const params = parseSearch(window.location.search);
    params.set('add', '1');
    const href = `${window.location.pathname}?${params.toString()}`;
    try {
      window.history.pushState({}, '', href);
    } catch {
      // Ignore navigation failures in restricted environments.
    }
  }

  closeAdd(): void {
    const current = this.route;
    if (current.name !== 'downloads' || !current.addOpen) return;
    this.route = { ...current, addOpen: false };
    if (typeof window === 'undefined') return;
    const params = parseSearch(window.location.search);
    params.delete('add');
    const search = params.toString();
    const href = `${window.location.pathname}${search ? `?${search}` : ''}`;
    try {
      window.history.replaceState(window.history.state, '', href);
    } catch {
      // Ignore navigation failures in restricted environments.
    }
  }

  destroy(): void {
    if (!this.listening || typeof window === 'undefined') return;
    window.removeEventListener('popstate', this.onPopState);
    this.listening = false;
  }
}

export const router = new RouterStore();
