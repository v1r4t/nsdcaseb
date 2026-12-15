import type { ReactNode } from 'react';

export const MIN_WIDTH: number;
export const MIN_HEIGHT: number;
export const TASKBAR: number;
export const SNAP_THRESHOLD: number;

export type SnapZone =
  | 'left'
  | 'right'
  | 'top'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right';

export type PersistedSnapZone = Exclude<SnapZone, 'top'>;

export interface WorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type SnapArea = Omit<WorkArea, 'x' | 'y'> & { x?: number; y?: number };

export interface SnapMinima {
  minWidth?: number;
  minHeight?: number;
}

export function getWorkArea(): WorkArea;

export function snapRect(
  zone: SnapZone,
  area: SnapArea,
  minima?: SnapMinima,
): WindowRect | null;

export function snapZoneAt(
  x: number,
  y: number,
  area: { width: number; height: number; threshold?: number },
): SnapZone | null;

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowRecord {
  id: string;
  appKey: string;
  title: string;
  icon: string;
  route: string | null;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  dialog: boolean;
  prevRect?: WindowRect | null;
  snap?: SnapZone | null;
  params?: unknown;
}

export interface WindowApp {
  title: string;
  icon: string;
  route: string | null;
  width?: number;
  height?: number;
  minWidth?: number;
  minHeight?: number;
  Component: (props: { windowId: string; params?: unknown }) => ReactNode;
  menus?: unknown[] | null;
  dialog?: boolean;
}

export interface AlertOptions {
  title?: string;
  text?: string;
  icon?: string;
  buttons?: Array<{ label: string; value: string }>;
  onAction?: (value: string) => void;
}

export type CloseGuard = () => boolean;

export interface CloseGuardOptions {
  /** Runs only when the user confirms Discard in the close prompt. */
  onDiscard?: () => void;
}

export interface WindowsApi {
  apps: Record<string, WindowApp>;
  windows: WindowRecord[];
  messages: Array<{ id: string; title: string; text: string; icon?: string }>;
  announcement: string;
  activeId: string | null;
  compact: boolean;
  openApp: (
    key: string,
    options?: {
      x?: number;
      y?: number;
      params?: unknown;
      /** Suppress the live-region announcement for ambient/auto-open windows. */
      silent?: boolean;
      announce?: boolean;
    },
  ) => boolean;
  focusWindow: (id: string) => void;
  closeWindow: (id: string, onClosed?: () => void) => boolean;
  /** Registers a per-window close guard; returns an unregister function. */
  registerCloseGuard: (
    id: string,
    guard: CloseGuard,
    options?: CloseGuardOptions,
  ) => () => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximize: (id: string) => void;
  moveWindow: (id: string, x: number, y: number) => void;
  setWindowRect: (id: string, rect: WindowRect) => void;
  commitWindowRect: (
    id: string,
    rect?: WindowRect,
    options?: { fill?: boolean; snap?: PersistedSnapZone | null },
  ) => void;
  snapWindow: (id: string, zone: SnapZone) => boolean;
  restoreWindowRect: (id: string) => boolean;
  alertUser: (options?: AlertOptions) => string;
  closeMessage: (id: string) => void;
}

export function WindowManagerProvider(props: {
  apps: Record<string, WindowApp>;
  children: ReactNode;
}): JSX.Element;

export function useWindows(): WindowsApi;
export function useOptionalWindows(): WindowsApi | null;
