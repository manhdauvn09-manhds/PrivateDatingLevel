// Lightweight client-side PII pre-filter. Strictly best-effort — backend
// remains the gate of last resort (PHASE-08 §S5). We only catch the obvious
// patterns so users get fast UX feedback while typing.

const PHONE_RE = /(?:\+?\d[\s\-.()]*){8,}/;
// Local-part is intentionally permissive; we just want to recognise email shapes.
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;

export type PiiKind = "phone" | "email" | "url";

export function detectPii(value: string): PiiKind | null {
  if (!value) return null;
  if (EMAIL_RE.test(value)) return "email";
  if (PHONE_RE.test(value)) return "phone";
  if (URL_RE.test(value)) return "url";
  return null;
}

export function containsPii(value: string): boolean {
  return detectPii(value) !== null;
}
