import type { ReactNode } from 'react';

export default function Explorer(props: {
  heading: string;
  activeKey?: string;
  windowId?: string;
  toolbarExtra?: ReactNode;
  preview?: ReactNode;
  statusLeft?: ReactNode;
  statusMiddle?: string;
  children: ReactNode;
}): JSX.Element;
