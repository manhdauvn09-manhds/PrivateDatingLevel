// Centralised HTTP client. All FE network calls flow through this instance so
// retry/auth/error semantics stay consistent.
//
// Strategy:
//   • `credentials: "include"` so the BFF cookies (`pld_session`/`pld_refresh`)
//     are sent with every request.
//   • Single 401 retry: when an authenticated request fails, hit the BFF
//     `/api/auth/refresh` route once and replay the original request.
//   • PHASE-04 only sets up the instance; PHASE-06 plugs in the real refresh
//     endpoint behaviour and the typed wrappers.
import ky, { type Options } from "ky";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const REFRESH_ENDPOINT = "/api/auth/refresh";

let refreshInFlight: Promise<Response> | null = null;

function refreshOnce(): Promise<Response> {
  if (!refreshInFlight) {
    refreshInFlight = fetch(REFRESH_ENDPOINT, {
      method: "POST",
      credentials: "include",
    }).finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

export const api = ky.create({
  // Default to same-origin so the Next.js BFF receives every request.
  prefix: "/api",
  credentials: "include",
  retry: { limit: 0 }, // we handle 401-retry ourselves below
  timeout: 15_000,
  hooks: {
    afterResponse: [
      async ({ request, response }) => {
        if (response.status !== 401 || request.url.endsWith(REFRESH_ENDPOINT)) {
          return response;
        }
        // Try once to refresh, then replay the original request.
        const refreshed = await refreshOnce();
        if (!refreshed.ok) return response;
        return ky(request, { retry: { limit: 0 } });
      },
    ],
    beforeError: [
      async ({ error }) => {
        // ky's HTTPError carries `.response`; other errors (network, abort) do not.
        const httpResponse = (error as { response?: Response }).response;
        let body: unknown;
        let status = 0;
        if (httpResponse) {
          status = httpResponse.status;
          try {
            body = await httpResponse.clone().json();
          } catch {
            body = undefined;
          }
        }
        const wrapped = new ApiError(error.message, status, body);
        wrapped.stack = error.stack;
        return wrapped;
      },
    ],
  },
});

export type ApiOptions = Options;
