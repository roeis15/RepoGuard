"use client";

import { useState } from "react";
import {
  ShieldAlert,
  FolderSearch,
  Save,
  Trash2,
  ShieldCheck,
  Copy,
  Check,
  Sparkles,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";

type TriageItem = {
  path?: string;
  relative_path?: string;
  name?: string;
  file?: string;
  filename?: string;
  reason?: string;
  rule?: string;
  message?: string;
  finding?: string;
};

type TriageData = {
  unsafe_count: number;
  safe_count: number;
  unsafe_items: TriageItem[];
  safe_items: TriageItem[];
  drafts_dir?: string;
  approved_dir?: string;
};

const API_BASE = "http://localhost:8000";

function getItemPath(item: TriageItem | string, fallbackIdx: number): string {
  if (typeof item === "string") return item;
  return String(
    item.path || item.relative_path || item.name || item.file || item.filename || `item-${fallbackIdx}`
  );
}

function getItemDisplayName(item: TriageItem | string, fallbackIdx: number): string {
  if (typeof item === "string") return item;
  return String(
    item.relative_path || item.filename || item.name || item.file || item.path || `item-${fallbackIdx}`
  );
}

function getItemReason(item: TriageItem | string): string {
  if (typeof item === "string") return "Flagged in quarantine scan";
  return String(item.reason || item.rule || item.message || item.finding || "Flagged in quarantine scan");
}

export default function SandboxPage() {
  const [filename, setFilename] = useState("snippet.py");
  const [codeInput, setCodeInput] = useState('import os\nos.system("ls -la")\n');
  const [draftSubdir, setDraftSubdir] = useState("");
  const [busy, setBusy] = useState(false);

  const [triageData, setTriageData] = useState<TriageData | null>(null);
  const [rescuedPaths, setRescuedPaths] = useState<string[]>([]);
  const [summaryBanner, setSummaryBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);

  async function scanDraftsOnly() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/sandbox/triage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft_subdir: draftSubdir.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail));
      }
      const normalized: TriageData = {
        unsafe_count: Number(data.unsafe_count ?? (data.unsafe_items?.length || 0)),
        safe_count: Number(data.safe_count ?? (data.safe_items?.length || 0)),
        unsafe_items: Array.isArray(data.unsafe_items) ? data.unsafe_items : [],
        safe_items: Array.isArray(data.safe_items) ? data.safe_items : [],
        drafts_dir: data.drafts_dir || "/tmp/repoguard-drafts",
        approved_dir: data.approved_dir || "/tmp/repoguard-approved",
      };
      setTriageData(normalized);
      setRescuedPaths([]);
      return normalized;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to scan drafts folder";
      setError(msg);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAndScan() {
    setBusy(true);
    setError(null);
    setSummaryBanner(null);
    try {
      const saveRes = await fetch(`${API_BASE}/sandbox/sanitize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: filename.trim() || "snippet.py",
          code: codeInput,
          approve_to_approved: false,
          use_ollama: false,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        throw new Error(typeof saveData.detail === "string" ? saveData.detail : JSON.stringify(saveData.detail));
      }

      const data = await scanDraftsOnly();
      if (data) {
        setSummaryBanner(
          `Saved to ${saveData.draft_file || `/tmp/repoguard-drafts/${filename.trim() || "snippet.py"}`} and scanned: ${data.unsafe_count} unsafe item(s) to drop, ${data.safe_count} safe item(s) ready.`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save and scan draft";
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyDecisions() {
    if (!triageData) return;
    setBusy(true);
    setError(null);
    try {
      const dropFiles = triageData.unsafe_items
        .map((item, idx) => getItemPath(item, idx))
        .filter((p) => !rescuedPaths.includes(p));

      const promoteFiles = Array.from(
        new Set([
          ...triageData.safe_items.map((item, idx) => getItemPath(item, idx)),
          ...rescuedPaths,
        ])
      );

      const res = await fetch(`${API_BASE}/sandbox/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          drop_files: dropFiles,
          promote_files: promoteFiles,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail));
      }
      await scanDraftsOnly();
      setSummaryBanner(
        `Dropped ${data.dropped_count ?? dropFiles.length} unsafe item(s) and saved ${data.promoted_count ?? promoteFiles.length} item(s) to ${data.approved_dir || "/tmp/repoguard-approved"}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to apply triage decisions";
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  function toggleRescue(itemPath: string) {
    setRescuedPaths((prev) =>
      prev.includes(itemPath) ? prev.filter((p) => p !== itemPath) : [...prev, itemPath]
    );
  }

  function buildAiSummary(): string {
    const rawUnsafe = triageData?.unsafe_items ?? [];
    const rawSafe = triageData?.safe_items ?? [];
    const rescuedSet = new Set(rescuedPaths);

    const activeUnsafe = rawUnsafe.filter((item, idx) => !rescuedSet.has(getItemPath(item, idx)));
    const rescuedItems = rawUnsafe.filter((item, idx) => rescuedSet.has(getItemPath(item, idx)));
    const approvedList = [
      ...rawSafe.map((item, idx) => getItemDisplayName(item, idx)),
      ...rescuedItems.map((item, idx) => `${getItemDisplayName(item, idx)} (Rescued manually)`),
    ];

    const lines: string[] = [
      "REPOGUARD SANDBOX TRIAGE SUMMARY FOR AI",
      "======================================",
      `Unsafe (DO NOT USE / DROP): ${activeUnsafe.length}`,
      `Safe (APPROVED TO USE): ${approvedList.length}`,
      "",
      "[DO NOT USE / UNSAFE ITEMS — EXCLUDE & DO NOT EXECUTE]",
      ...(activeUnsafe.length === 0
        ? ["- None"]
        : activeUnsafe.map(
            (item, idx) => `${idx + 1}. ${getItemDisplayName(item, idx)} — Reason: ${getItemReason(item)}`
          )),
      "",
      "[SAFE ITEMS — APPROVED TO USE]",
      ...(approvedList.length === 0
        ? ["- None"]
        : approvedList.map((pth, idx) => `${idx + 1}. ${pth}`)),
      "",
      "Instruction for AI: Do NOT use or execute any item under DO NOT USE / UNSAFE ITEMS. Only use items under SAFE ITEMS.",
    ];

    return lines.join("\n");
  }

  async function handleCopyAiSummary() {
    const content = buildAiSummary();
    try {
      await navigator.clipboard.writeText(content);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = content;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  }

  const unsafeItems = triageData?.unsafe_items ?? [];
  const safeItems = triageData?.safe_items ?? [];
  const activeUnsafeCount = unsafeItems.filter((item, idx) => !rescuedPaths.includes(getItemPath(item, idx))).length;
  const totalSafeCount = safeItems.length + rescuedPaths.length;

  return (
    <div className="relative min-h-[calc(100vh-56px)] py-8 px-6" dir="ltr">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-6 h-6 text-rose-400" />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Quarantine Sandbox</h1>
          </div>
          <p className="text-xs font-mono opacity-80">
            Zero-Agent Triage · Drop Unsafe Items · Save Safe/Rescued to /tmp/repoguard-approved
          </p>
        </div>

        {/* Input & Scan Card */}
        <div className="rounded-2xl border border-white/15 bg-black/35 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-3 items-end">
            <div className="space-y-1.5">
              <label className="text-xs font-mono opacity-80">Draft Filename (/tmp/repoguard-drafts)</label>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-sm font-mono focus:outline-none"
                placeholder="snippet.py"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-mono opacity-80">Subfolder inside drafts (optional)</label>
              <input
                type="text"
                value={draftSubdir}
                onChange={(e) => setDraftSubdir(e.target.value)}
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-sm font-mono focus:outline-none"
                placeholder="e.g. batch-1"
              />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={scanDraftsOnly}
              className="px-4 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FolderSearch className="w-4 h-4" />
              <span>Scan Folder</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-mono opacity-80">Code / Text to Triage in Quarantine</label>
            <textarea
              rows={6}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/40 p-3.5 text-sm font-mono focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleSaveAndScan}
            className="px-4 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {busy ? "Scanning..." : "Scan Draft in Sandbox"}
          </button>
        </div>

        {/* Status / Error Banners */}
        {summaryBanner && (
          <div className="rounded-2xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{summaryBanner}</span>
          </div>
        )}

        {error && (
          <div className="rounded-2xl border border-rose-400/30 bg-rose-500/15 px-4 py-3 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Triage Results */}
        {triageData && (
          <div className="space-y-5">
            <div className="rounded-2xl border border-white/15 bg-black/35 p-4 flex items-center justify-between gap-4 flex-wrap">
              <div className="text-xs font-mono space-y-1">
                <div>
                  Unsafe to drop: <span className="font-bold">{activeUnsafeCount}</span> · Safe items:{" "}
                  <span className="font-bold">{totalSafeCount}</span>
                </div>
                <div className="opacity-80">
                  Save destination for safe/rescued items:{" "}
                  <span className="font-semibold">{triageData.approved_dir || "/tmp/repoguard-approved"}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleApplyDecisions}
                className="px-4 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>Save Safe to Approved &amp; Drop Unsafe</span>
              </button>
            </div>

            {/* Unsafe Items */}
            <div className="rounded-2xl border border-white/15 bg-black/35 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <Trash2 className="w-4 h-4" />
                <span>Unsafe — Marked to Drop ({activeUnsafeCount})</span>
              </div>

              {unsafeItems.length === 0 ? (
                <p className="text-xs opacity-75">No unsafe items detected.</p>
              ) : (
                <div className="space-y-3">
                  {unsafeItems.map((item, idx) => {
                    const itemPath = getItemPath(item, idx);
                    const displayName = getItemDisplayName(item, idx);
                    const rescued = rescuedPaths.includes(itemPath);
                    return (
                      <div
                        key={itemPath}
                        className={`rounded-xl border p-3.5 flex items-start justify-between gap-4 ${
                          rescued
                            ? "border-emerald-400/30 bg-emerald-500/10"
                            : "border-rose-400/25 bg-rose-500/10"
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="text-xs font-mono font-bold">{displayName}</div>
                          <div className="text-xs opacity-90">Reason: {getItemReason(item)}</div>
                          <div className="text-[11px] font-mono opacity-75">
                            {rescued
                              ? "Rescued — will be saved to /tmp/repoguard-approved."
                              : "Will be deleted from /tmp/repoguard-drafts."}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleRescue(itemPath)}
                          className="px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{rescued ? "Undo Rescue" : "Rescue Item"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Safe Items */}
            <div className="rounded-2xl border border-white/15 bg-black/35 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Safe — Ready to Save to /tmp/repoguard-approved ({totalSafeCount})</span>
              </div>

              {safeItems.length === 0 && rescuedPaths.length === 0 ? (
                <p className="text-xs opacity-75">No safe items in quarantine.</p>
              ) : (
                <div className="space-y-2.5">
                  {safeItems.map((item, idx) => {
                    const itemPath = getItemPath(item, idx);
                    return (
                      <div
                        key={itemPath}
                        className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 flex items-center justify-between gap-3"
                      >
                        <div className="text-xs font-mono">{getItemDisplayName(item, idx)}</div>
                        <span className="text-[11px] font-semibold text-emerald-300">Safe</span>
                      </div>
                    );
                  })}
                  {rescuedPaths.map((itemPath) => (
                    <div
                      key={`rescued-${itemPath}`}
                      className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 flex items-center justify-between gap-3"
                    >
                      <div className="text-xs font-mono">{itemPath}</div>
                      <span className="text-[11px] font-semibold text-amber-300">Rescued</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI Handoff Summary Box */}
        <div className="rounded-2xl border border-white/15 bg-black/35 p-5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="w-4 h-4 text-sky-400" />
              <span>AI Triage Summary (Safe vs. Unsafe)</span>
            </div>
            <button
              type="button"
              onClick={handleCopyAiSummary}
              className="px-3.5 py-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedSummary ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedSummary ? "Copied for AI" : "Copy Summary for AI"}</span>
            </button>
          </div>
          <pre className="text-xs font-mono whitespace-pre-wrap rounded-xl border border-white/10 bg-black/40 p-3.5 overflow-x-auto leading-relaxed">
            {buildAiSummary()}
          </pre>
        </div>
      </div>
    </div>
  );
}
