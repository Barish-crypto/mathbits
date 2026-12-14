"use client";

/**
 * Bounded Singularity lát 1 — đề xuất tự cải thiện có phanh, chờ duyệt.
 * Hệ thống gom lỗi lặp lại thành đề xuất một giả thuyết trong allowlist
 * hẹp; panel này chỉ xem và duyệt/từ chối. Chưa tự áp dụng code.
 */
import React, { useCallback, useEffect, useState } from "react";

interface Cluster {
  clusterId: string;
  category: string;
  code: string;
  count: number;
  severityScore: number;
  sampleMessages: string[];
}

interface Proposal {
  proposalId: string;
  category: string;
  hypothesis: string;
  change: { surface: string; files: string[]; description: string };
  predictedImprovement: { metric: string; baseline: number; target: number; unit: string };
  evidenceCount: number;
  status: string;
  scoreBefore: number | null;
  scoreAfter: number | null;
}

const STATUS_LABEL: Record<string, string> = {
  proposed: "Chờ duyệt",
  approved: "Đã duyệt — chờ áp dụng",
  rejected: "Đã từ chối",
  applied: "Đã áp dụng",
  rolled_back: "Đã rollback",
};

export function BoundedSingularityPanel() {
  const [clusters, setClusters] = useState<Cluster[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/autonomous-creator/bounded-singularity", {
        cache: "no-store",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { clusters?: Cluster[]; ledger?: { proposals?: Proposal[] } };
        error?: { message?: string };
      };
      if (!json.ok) throw new Error(json.error?.message ?? "Không tải được đề xuất");
      setClusters(json.data?.clusters ?? []);
      setProposals(json.data?.ledger?.proposals ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được đề xuất");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const generate = async () => {
    setBusy(true);
    try {
      const res = await fetch(
        "/api/v1/autonomous-creator/bounded-singularity/generate",
        { method: "POST" },
      );
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!json.ok) throw new Error(json.error?.message ?? "Sinh đề xuất thất bại");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sinh đề xuất thất bại");
    } finally {
      setBusy(false);
    }
  };

  const decide = async (proposalId: string, decision: "approved" | "rejected") => {
    setBusy(true);
    try {
      const res = await fetch(
        `/api/v1/autonomous-creator/bounded-singularity/proposals/${proposalId}/decision`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );
      const json = (await res.json()) as { ok?: boolean; error?: { message?: string } };
      if (!json.ok) throw new Error(json.error?.message ?? "Duyệt thất bại");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Duyệt thất bại");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      data-testid="bounded-singularity-panel"
      className="ku-card rounded-2xl p-5"
      aria-label="Bounded Singularity — đề xuất tự cải thiện có phanh"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-100">
            Bounded Singularity — đề xuất tự cải thiện
          </h3>
          <p className="mt-1 text-sm text-slate-400">
            Lỗi lặp lại được gom cụm thành đề xuất một giả thuyết trong allowlist hẹp.
            Duyệt ở đây chưa tự sửa code; áp dụng vẫn qua Muse/Abigail.
          </p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void generate()}
          className="rounded-lg bg-cyan-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
        >
          Sinh đề xuất từ lỗi lặp lại
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-rose-300">{error}</p>}

      {clusters.length > 0 && (
        <div className="mt-4 space-y-1 text-sm text-slate-300">
          {clusters.slice(0, 5).map((cluster) => (
            <p key={cluster.clusterId}>
              <span className="font-medium text-slate-100">{cluster.code}</span> —{" "}
              {cluster.count} lần, điểm nặng {cluster.severityScore}
              {cluster.sampleMessages[0] ? `: ${cluster.sampleMessages[0]}` : ""}
            </p>
          ))}
        </div>
      )}

      <div className="mt-4 space-y-3">
        {proposals.length === 0 && (
          <p className="text-sm text-slate-400">
            Chưa có đề xuất nào. Cần lỗi lặp lại ít nhất 2 lần mới sinh đề xuất.
          </p>
        )}
        {[...proposals].reverse().map((proposal) => (
          <article
            key={proposal.proposalId}
            className="rounded-xl border border-slate-800 bg-slate-950/60 p-4"
          >
            <p className="text-sm font-medium text-slate-100">{proposal.hypothesis}</p>
            <p className="mt-1 text-sm text-slate-400">
              {proposal.change.description} · File: {proposal.change.files.join(", ")} ·
              Bằng chứng: {proposal.evidenceCount} lần · Dự đoán{" "}
              {proposal.predictedImprovement.metric}: {proposal.predictedImprovement.baseline} →{" "}
              {proposal.predictedImprovement.target} {proposal.predictedImprovement.unit}
            </p>
            <p className="mt-1 text-sm text-slate-300">
              Trạng thái: {STATUS_LABEL[proposal.status] ?? proposal.status}
              {proposal.scoreBefore !== null && ` · Điểm QA trước: ${proposal.scoreBefore}`}
              {proposal.scoreAfter !== null && ` · Sau: ${proposal.scoreAfter}`}
            </p>
            {proposal.status === "proposed" && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide(proposal.proposalId, "approved")}
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  Duyệt
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void decide(proposal.proposalId, "rejected")}
                  className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
                >
                  Từ chối
                </button>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
