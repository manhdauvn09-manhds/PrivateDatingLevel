// Voice utilities — permission probing and mm:ss duration formatting.
// Backend voice endpoints chưa sẵn sàng (PHASE-15 plan); module này là phần
// FE scaffold để khi BE bổ sung MinIO upload + Mediasoup SFU thì chỉ cần
// nối API.

export type MicPermissionState =
  | "granted"
  | "denied"
  | "prompt"
  | "no_device"
  | "in_use"
  | "unsupported";

/**
 * Best-effort probe of microphone permission. Uses Permissions API where
 * available; falls back to a `getUserMedia` probe with immediate stop
 * to detect denied / no_device / in_use.
 */
export async function probeMicPermission(): Promise<MicPermissionState> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return "unsupported";
  }
  // Permissions API: not available in Safari for "microphone" but try.
  try {
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions;
    if (perms?.query) {
      const p = await perms.query({ name: "microphone" as PermissionName });
      if (p.state === "granted" || p.state === "denied" || p.state === "prompt") {
        return p.state;
      }
    }
  } catch {
    // ignore — fall through to getUserMedia probe
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return "granted";
  } catch (err) {
    const e = err as DOMException;
    if (e.name === "NotAllowedError" || e.name === "SecurityError") return "denied";
    if (e.name === "NotFoundError" || e.name === "OverconstrainedError") return "no_device";
    if (e.name === "NotReadableError") return "in_use";
    return "denied";
  }
}

/** Format milliseconds to mm:ss (clamped at 99:59 for safety). */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.min(Math.floor(ms / 1000), 99 * 60 + 59));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const VOICE_NOTE_MAX_MS = 60_000; // 60s cap for note
export const VOICE_CALL_MAX_MS = 30 * 60_000; // 30 min cap for masked call
