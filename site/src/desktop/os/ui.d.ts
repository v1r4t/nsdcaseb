import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

export function Button(
  props: { children?: ReactNode; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>,
): JSX.Element;

export function Field(props: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}): JSX.Element;

export function GroupBox(props: {
  legend: string;
  className?: string;
  children: ReactNode;
}): JSX.Element;

export function Checkbox(
  props: { label: string; className?: string } & InputHTMLAttributes<HTMLInputElement>,
): JSX.Element;

export function Tabs(props: {
  tabs: Array<{ id: string; label: string }>;
  active: string;
  onSelect: (id: string) => void;
  idBase?: string;
}): JSX.Element;
