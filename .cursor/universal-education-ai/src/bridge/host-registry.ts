import type { BridgeExecutionMode, BridgeHostCapabilities, HostExecutor } from "./bridge-types.js";
import { detectBridgeHostCapabilities } from "./host-capability.js";

export type HostAdapterKind =
  | "injected"
  | "manual"
  | "sequential"
  | "prepared"
  | "mock"
  | "native_unavailable";

export interface RegisteredHostAdapter {
  kind: HostAdapterKind;
  execution_mode: BridgeExecutionMode;
  capabilities: BridgeHostCapabilities;
  executor?: HostExecutor;
  priority: number;
}

/**
 * Registry of host adapters. Native Node launch remains unavailable.
 */
export class HostRegistry {
  private adapters = new Map<string, RegisteredHostAdapter>();

  constructor() {
    this.register({
      kind: "native_unavailable",
      execution_mode: "prepared_only",
      capabilities: detectBridgeHostCapabilities(),
      priority: 100,
    });
    this.register({
      kind: "sequential",
      execution_mode: "sequential",
      capabilities: detectBridgeHostCapabilities({
        hostIdentifier: "sequential-local",
        canLaunchTask: false,
        canReceiveResult: true,
        canCollectArtifacts: true,
        notes: ["Local sequential ack / injected sequential runner"],
      }),
      priority: 50,
    });
    this.register({
      kind: "manual",
      execution_mode: "manual_host",
      capabilities: detectBridgeHostCapabilities({
        hostIdentifier: "manual-host",
        canLaunchTask: false,
        canReceiveResult: "unknown",
        canCollectArtifacts: "unknown",
        canCancelTask: false,
        notes: ["Writes envelopes; human/chat agent must launch Task"],
      }),
      priority: 40,
    });
    this.register({
      kind: "prepared",
      execution_mode: "prepared_only",
      capabilities: detectBridgeHostCapabilities({
        hostIdentifier: "prepared-only",
        notes: ["Payload preparation only — not execution"],
      }),
      priority: 90,
    });
    this.register({
      kind: "mock",
      execution_mode: "mock",
      capabilities: detectBridgeHostCapabilities({
        hostIdentifier: "mock-test",
        canLaunchTask: true,
        canReceiveResult: true,
        canCollectArtifacts: true,
        supportsParallelExecution: true,
        maxConcurrency: 4,
        notes: ["UNIT TEST MOCK — never label as real"],
      }),
      priority: 0,
    });
  }

  register(adapter: RegisteredHostAdapter): void {
    this.adapters.set(adapter.kind, adapter);
  }

  registerInjected(executor: HostExecutor, caps?: Partial<BridgeHostCapabilities>): void {
    const fromExecutor = (() => {
      try {
        const c = executor.capabilities();
        if (c && typeof (c as { then?: unknown }).then === "function") return null;
        return c as BridgeHostCapabilities;
      } catch {
        return null;
      }
    })();

    const merged = { ...(fromExecutor || {}), ...(caps || {}) } as Partial<BridgeHostCapabilities>;
    const baseCaps = detectBridgeHostCapabilities({
      hostIdentifier: merged.hostIdentifier || "injected-host",
      integrationVersion: merged.integrationVersion || "m2.1-injected",
      canLaunchTask: merged.canLaunchTask ?? true,
      canReceiveResult: merged.canReceiveResult ?? true,
      canCollectArtifacts: merged.canCollectArtifacts ?? true,
      canCancelTask: merged.canCancelTask ?? "unknown",
      supportsParallelExecution: merged.supportsParallelExecution ?? "unknown",
      maxConcurrency: merged.maxConcurrency ?? "unknown",
      supportsStreaming: merged.supportsStreaming ?? "unknown",
      notes: ["Trusted HostExecutor injected", ...(merged.notes || [])],
      capabilityClassification: {
        launch_from_node: "VERIFIED_SUPPORTED_INTEGRATION",
        receive_result_via_injection: "VERIFIED_SUPPORTED_INTEGRATION",
        ...(merged.capabilityClassification || {}),
      },
    });
    this.register({
      kind: "injected",
      execution_mode: "real_injected",
      capabilities: baseCaps,
      executor,
      priority: 10,
    });
  }

  get(kind: HostAdapterKind): RegisteredHostAdapter | undefined {
    return this.adapters.get(kind);
  }

  list(): RegisteredHostAdapter[] {
    return [...this.adapters.values()].sort((a, b) => a.priority - b.priority);
  }

  selectPreferred(
    preference: BridgeExecutionMode[],
    opts?: { allowMock?: boolean }
  ): RegisteredHostAdapter {
    const map: Record<string, HostAdapterKind> = {
      real_injected: "injected",
      real_native: "native_unavailable",
      manual_host: "manual",
      sequential: "sequential",
      prepared_only: "prepared",
      mock: "mock",
    };
    for (const mode of preference) {
      if (mode === "mock" && !opts?.allowMock) continue;
      if (mode === "real_native") continue; // unavailable
      const kind = map[mode];
      const adapter = kind ? this.adapters.get(kind) : undefined;
      if (!adapter) continue;
      if (mode === "real_injected" && !adapter.executor) continue;
      return adapter;
    }
    return this.adapters.get("sequential")!;
  }
}
