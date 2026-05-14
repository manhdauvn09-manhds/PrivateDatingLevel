// PHASE-18c — k6 SSE smoke load test.
// Run: k6 run scripts/k6/sse-smoke.js -e BASE=https://app -e USERS=50 -e SESSION=<jwt>
//
// k6 doesn't have native SSE; we use the HTTP streaming response.

import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE || "http://localhost:3000";
const USERS = parseInt(__ENV.USERS || "20", 10);
const SESSION = __ENV.SESSION || "";

export const options = {
  scenarios: {
    sse_subscribers: {
      executor: "constant-vus",
      vus: USERS,
      duration: "60s",
    },
  },
  thresholds: {
    // Initial response time must be < 1s — anything slower means the proxy
    // is buffering or the upstream is slow to start the stream.
    http_req_duration: ["p(95) < 1000"],
    http_req_failed: ["rate < 0.05"],
  },
};

export default function () {
  if (!SESSION) {
    throw new Error("Set SESSION=<pld_session cookie value>");
  }

  const url = `${BASE}/api/sse/notifications`;
  const res = http.get(url, {
    headers: { Cookie: `pld_session=${SESSION}`, Accept: "text/event-stream" },
    timeout: "65s",
    // k6 by default reads the full body; for SSE this means it'll wait the
    // full duration before returning, which is what we want for soak.
  });

  check(res, {
    "status 200": (r) => r.status === 200,
    "Content-Type SSE": (r) =>
      (r.headers["Content-Type"] || "").includes("text/event-stream"),
    // Should have at least one chunk by now (keepalive every 25s).
    "received bytes": (r) => (r.body || "").length > 0,
  });

  // Brief idle so VUs don't all reconnect at once when the scenario loops.
  sleep(1);
}
