import type { BridgeHostCapabilities, CapabilityState, ConcurrencyState, TriState } from "./bridge-types.js";

/** Never default unknown → true. */
export function tri(value: TriState | undefined): TriState {
  if (value === true) return true;
  if (value === false) return false;
  return "unknown";
}

export function detectBridgeHostCapabilities(
  overrides?: Partial<BridgeHostCapabilities>
): BridgeHostCapabilities {
  const classification: Record<string, CapabilityState> = {
    launch_from_node: "UNSUPPORTED",
    launch_from_chat_task_tool: "VERIFIED_NATIVE",
    receive_result_in_node_auto: "UNSUPPORTED",
    receive_result_via_injection: "VERIFIED_SUPPORTED_INTEGRATION",
    collect_artifacts_via_files: "MANUAL_HOST_ACTION",
    cancel_from_node: "UNSUPPORTED",
    parallel_from_chat: "VERIFIED_NATIVE",
    parallel_from_node: "UNSUPPORTED",
    cursor_sdk_optional: "VERIFIED_SUPPORTED_INTEGRATION",
  };

  const base: BridgeHostCapabilities = {
    hostIdentifier: "node-tsx-package",
    integrationVersion: "m2.1.0",
    canLaunchTask: false,
    canReceiveResult: false,
    canCollectArtifacts: "unknown",
    canCancelTask: false,
    supportsParallelExecution: false,
    maxConcurrency: null,
    supportsStreaming: false,
    capabilityClassification: classification,
    notes: [
      "Node package cannot invoke Cursor Task tool",
      "real_injected requires trusted HostExecutor injection",
      "manual_host writes envelopes for human/chat agent launch",
      "@cursor/sdk not bundled (paid/auth path); optional later",
    ],
  };

  if (!overrides) return base;

  return {
    ...base,
    ...overrides,
    canLaunchTask: tri(overrides.canLaunchTask ?? base.canLaunchTask),
    canReceiveResult: tri(overrides.canReceiveResult ?? base.canReceiveResult),
    canCollectArtifacts: tri(overrides.canCollectArtifacts ?? base.canCollectArtifacts),
    canCancelTask: tri(overrides.canCancelTask ?? base.canCancelTask),
    supportsParallelExecution: tri(
      overrides.supportsParallelExecution ?? base.supportsParallelExecution
    ),
    supportsStreaming: tri(overrides.supportsStreaming ?? base.supportsStreaming),
    maxConcurrency:
      overrides.maxConcurrency === undefined ? base.maxConcurrency : overrides.maxConcurrency,
    capabilityClassification: {
      ...base.capabilityClassification,
      ...(overrides.capabilityClassification || {}),
    },
    notes: [...base.notes, ...(overrides.notes || [])],
  };
}

export function concurrencyStateFromCaps(
  caps: BridgeHostCapabilities,
  activeCount: number
): ConcurrencyState {
  if (caps.supportsParallelExecution === false) return "NOT_SUPPORTED";
  if (caps.supportsParallelExecution === "unknown") return "UNKNOWN";
  if (caps.maxConcurrency === "unknown" || caps.maxConcurrency == null) {
    return activeCount > 0 ? "ACTIVE" : "VERIFIED";
  }
  if (activeCount >= caps.maxConcurrency) return "SATURATED";
  if (activeCount > 0) return "ACTIVE";
  return "VERIFIED";
}

export function assertRealModeAllowed(
  mode: string,
  caps: BridgeHostCapabilities
): string | null {
  if (mode === "real_native" && caps.canLaunchTask !== true) {
    return "real_native requires canLaunchTask=true (verified)";
  }
  if (mode === "real_injected" && caps.canLaunchTask !== true) {
    return "real_injected requires injected HostExecutor with canLaunchTask=true";
  }
  return null;
}
