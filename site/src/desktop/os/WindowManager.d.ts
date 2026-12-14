import type { ReactNode } from 'react';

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

export interface WindowsApi {
  apps: Record<string, WindowApp>;
  windows: WindowRecord[];
  messages: Array<{ id: string; title: string; text: string; icon?: string }>;
  activeId: string | null;
  compact: boolean;
  openApp: (key: string, options?: { x?: number; y?: number; params?: unknown }) => boolean;
  focusWindow: (id: string) => void;
  closeWindow: (id: string) => void;
  minimizeWindow: (id: string) => void;
  restoreWindow: (id: string) => void;
  toggleMaximize: (id: string) => void;
  moveWindow: (id: string, x: number, y: number) => void;
  resizeWindow: (id: string, width: number, height: number) => void;
  alertUser: (options?: AlertOptions) => string;
  closeMessage: (id: string) => void;
}

export function WindowManagerProvider(props: {
  apps: Record<string, WindowApp>;
  children: ReactNode;
}): JSX.Element;

export function useWindows(): WindowsApi;
