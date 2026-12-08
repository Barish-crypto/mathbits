import crypto from "node:crypto";
import type { BridgeExecutionMode, ExecutionReceipt } from "./bridge-types.js";

const REAL_MODES: BridgeExecutionMode[] = ["real_native", "real_injected", "host_mediated"];

export class ReceiptError extends Error {
  constructor(
    message: string,
    public code: "FORGED" | "MISSING" | "MISMATCH" | "MODE"
  ) {
    super(message);
    this.name = "ReceiptError";
  }
}

/**
 * Create a receipt. For real_* modes, host_confirmation must come from the host
 * (non-empty, not package-generated "forge").
 */
export function createExecutionReceipt(opts: {
  execution_id: string;
  task_id: string;
  host_identifier: string;
  host_run_id: string;
  execution_mode: BridgeExecutionMode;
  host_confirmation: string;
  notes?: string[];
}): ExecutionReceipt {
  const real = REAL_MODES.includes(opts.execution_mode);
  if (real && (!opts.host_confirmation || opts.host_confirmation === "FORGED_BY_PACKAGE")) {
    throw new ReceiptError(
      "real_* modes require host-provided confirmation token",
      "FORGED"
    );
  }

  const real_host_execution =
    real && Boolean(opts.host_confirmation) && opts.host_confirmation !== "FORGED_BY_PACKAGE";

  if (!real && opts.execution_mode !== "manual_host") {
    // prepared/mock/sequential must never claim real
  }

  return {
    receipt_id: `rcpt-${crypto.randomBytes(6).toString("hex")}`,
    execution_id: opts.execution_id,
    task_id: opts.task_id,
    host_identifier: opts.host_identifier,
    host_run_id: opts.host_run_id,
    execution_mode: opts.execution_mode,
    confirmed_at: new Date().toISOString(),
    host_confirmation: opts.host_confirmation || `nonreal:${opts.execution_mode}`,
    real_host_execution,
    notes: opts.notes,
  };
}

export function validateExecutionReceipt(
  receipt: ExecutionReceipt | null | undefined,
  expected: { execution_id: string; task_id: string; requireReal?: boolean }
): void {
  if (!receipt) {
    if (expected.requireReal) throw new ReceiptError("Missing execution receipt", "MISSING");
    return;
  }
  if (receipt.execution_id !== expected.execution_id) {
    throw new ReceiptError("Receipt execution_id mismatch", "MISMATCH");
  }
  if (receipt.task_id !== expected.task_id) {
    throw new ReceiptError("Receipt task_id mismatch", "MISMATCH");
  }
  if (REAL_MODES.includes(receipt.execution_mode)) {
    if (!receipt.real_host_execution) {
      throw new ReceiptError("real_* receipt without real_host_execution", "MODE");
    }
    if (!receipt.host_confirmation || receipt.host_confirmation.startsWith("nonreal:")) {
      throw new ReceiptError("Invalid host confirmation for real mode", "FORGED");
    }
  } else if (receipt.real_host_execution) {
    throw new ReceiptError(
      `Mode ${receipt.execution_mode} cannot set real_host_execution=true`,
      "MODE"
    );
  }
}

export function classifyRealVsMock(
  mode: BridgeExecutionMode,
  receipt: ExecutionReceipt | null | undefined,
  failed?: boolean
): ObservabilityClass {
  if (failed) return "failed";
  if (mode === "real_native" && receipt?.real_host_execution) return "real_native";
  if (mode === "real_injected" && receipt?.real_host_execution) return "real_injected";
  if (mode === "host_mediated" && receipt?.real_host_execution) return "real_injected";
  if (mode === "manual_host") return "manual";
  if (mode === "prepared_only") return "prepared";
  if (mode === "sequential") return "sequential";
  if (mode === "mock") return "mock";
  return "failed";
}

export type ObservabilityClass =
  | "real_native"
  | "real_injected"
  | "manual"
  | "prepared"
  | "sequential"
  | "mock"
  | "failed";
