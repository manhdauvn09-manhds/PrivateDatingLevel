// Server-side helper to call the Go backend from BFF route handlers.
// Centralises base URL + JSON envelope so handlers stay 1-screen long.

const BACKEND_API_URL =
  process.env.BACKEND_BASE_URL ?? process.env.BACKEND_API_URL ?? "http://localhost:8080";

export interface BackendErrorBody {
  error?: string;
  message?: string;
}

export class BackendError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: BackendErrorBody,
  ) {
    super(message);
    this.name = "BackendError";
  }
}

interface BackendCallOptions<TBody> {
  path: `/${string}`; // must start with `/api/v1/...`
  method: "GET" | "POST" | "PUT" | "DELETE";
  body?: TBody;
  bearer?: string;
  /** Extra headers (e.g. forwarding `X-Forwarded-For`). */
  headers?: Record<string, string>;
}

export async function callBackend<TResp, TBody = unknown>(
  opts: BackendCallOptions<TBody>,
): Promise<TResp> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...opts.headers,
  };
  if (opts.bearer) headers["Authorization"] = `Bearer ${opts.bearer}`;

  const res = await fetch(`${BACKEND_API_URL}${opts.path}`, {
    method: opts.method,
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    // BFF→backend is server-to-server; never forward browser cookies.
    cache: "no-store",
  });

  if (!res.ok) {
    let body: BackendErrorBody | undefined;
    try {
      body = (await res.json()) as BackendErrorBody;
    } catch {
      body = undefined;
    }
    throw new BackendError(
      body?.message ?? `Backend ${res.status}`,
      res.status,
      body,
    );
  }

  // 204 No Content support.
  if (res.status === 204) return undefined as TResp;
  return (await res.json()) as TResp;
}
