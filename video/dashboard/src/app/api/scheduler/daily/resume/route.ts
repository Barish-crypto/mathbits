import { proxyToBackend } from "../../../../../lib/backend";

export async function POST() {
  return proxyToBackend("/api/scheduler/daily/resume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
}
