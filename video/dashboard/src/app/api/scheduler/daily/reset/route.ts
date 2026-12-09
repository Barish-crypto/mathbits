import { proxyToBackend } from "../../../../../lib/backend";

export async function POST() {
  return proxyToBackend("/api/scheduler/daily/reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
}
