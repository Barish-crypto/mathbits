import { proxyToBackend } from "../../../../../lib/backend";

export async function POST() {
  return proxyToBackend("/api/m6/recovery/sweep", { method: "POST" });
}
