/** D1 copy is plain text. Split on blank lines; never render it as HTML. */
export function paragraphs(body: string | null | undefined): string[] {
  return (body ?? '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\\r\\n|\\n/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean);
}

/** `2026-03-26` or a full timestamp becomes a short readable date. */
export function readableDate(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
