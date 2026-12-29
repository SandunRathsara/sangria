// Clipboard access for the add dialog (design-spec §7.2, ADD-3).
import { parseClipboardLinks } from './links';

export type ClipboardReadResult =
  { status: 'links'; text: string } | { status: 'empty' } | { status: 'unavailable' };

function clipboardReader(): (() => Promise<string>) | null {
  if (typeof navigator === 'undefined') return null;
  const clipboard = navigator.clipboard;
  if (!clipboard || typeof clipboard.readText !== 'function') return null;
  return () => clipboard.readText();
}

export async function readClipboardLinks(): Promise<ClipboardReadResult> {
  const read = clipboardReader();
  if (!read) return { status: 'unavailable' };

  let text: string;
  try {
    text = await read();
  } catch {
    return { status: 'unavailable' };
  }
  if (typeof text !== 'string') return { status: 'empty' };

  const valid = parseClipboardLinks(text);
  if (valid !== null) return { status: 'links', text: valid };
  return { status: 'empty' };
}

export async function readClipboardRaw(): Promise<string | null> {
  const read = clipboardReader();
  if (!read) return null;
  try {
    const text = await read();
    return typeof text === 'string' ? text : null;
  } catch {
    return null;
  }
}
