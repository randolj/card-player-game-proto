import { clear } from '../core/dom';

export interface Screen {
  el: HTMLElement;
  /** Called when the screen is torn down — stop loops, remove listeners. */
  destroy?(): void;
}

type Factory = (params: any) => Screen;

const routes = new Map<string, Factory>();
let host: HTMLElement | null = null;
let current: Screen | null = null;
let currentName = '';

export function registerScreen(name: string, factory: Factory): void {
  routes.set(name, factory);
}

export function mountRouter(el: HTMLElement): void {
  host = el;
}

export function currentScreen(): string {
  return currentName;
}

export function navigate(name: string, params: any = {}): void {
  const factory = routes.get(name);
  if (!factory) throw new Error(`No screen registered: ${name}`);
  if (!host) throw new Error('Router not mounted');

  current?.destroy?.();
  clear(host);

  currentName = name;
  current = factory(params);
  host.appendChild(current.el);
}
