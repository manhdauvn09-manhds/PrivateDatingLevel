// WebSocket manager skeleton.
// Encapsulates a single shared connection per room, with auto-reconnect and a
// minimal pub/sub surface. PHASE-09 (chat) will wire actual message handlers.
//
// Auth: the cookie `pld_session` is sent automatically on the WS upgrade
// because the connection targets the same origin. No JWT in the URL.
"use client";

export interface WsManagerOptions {
  url: string;
  onMessage?: (data: unknown) => void;
  onOpen?: () => void;
  onClose?: (event: CloseEvent) => void;
  onError?: (event: Event) => void;
  /** Initial reconnect delay in ms — doubled per attempt up to `maxReconnectDelay`. */
  reconnectDelay?: number;
  maxReconnectDelay?: number;
}

export class WsManager {
  private ws: WebSocket | null = null;
  private closedByCaller = false;
  private attempt = 0;

  constructor(private readonly opts: WsManagerOptions) {}

  connect(): void {
    this.closedByCaller = false;
    this.open();
  }

  send(data: unknown): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(typeof data === "string" ? data : JSON.stringify(data));
    return true;
  }

  close(): void {
    this.closedByCaller = true;
    this.ws?.close();
    this.ws = null;
  }

  private open(): void {
    const ws = new WebSocket(this.opts.url);
    this.ws = ws;

    ws.addEventListener("open", () => {
      this.attempt = 0;
      this.opts.onOpen?.();
    });
    ws.addEventListener("message", (e) => {
      let parsed: unknown = e.data;
      try {
        parsed = JSON.parse(e.data);
      } catch {
        // leave as raw string
      }
      this.opts.onMessage?.(parsed);
    });
    ws.addEventListener("error", (e) => this.opts.onError?.(e));
    ws.addEventListener("close", (e) => {
      this.opts.onClose?.(e);
      if (!this.closedByCaller) this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    const base = this.opts.reconnectDelay ?? 1_000;
    const max = this.opts.maxReconnectDelay ?? 30_000;
    const delay = Math.min(max, base * 2 ** this.attempt);
    this.attempt += 1;
    setTimeout(() => {
      if (this.closedByCaller) return;
      this.open();
    }, delay);
  }
}
