import { createBackendProxyHandlers } from "@/lib/proxyRouteFactory";

export const dynamic = "force-dynamic";

export const { GET, POST, PUT, PATCH, DELETE } = createBackendProxyHandlers("/api/creator-studio");
