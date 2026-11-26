"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";

interface AiScanSummaryCardProps {
  title: string;
  subtitle?: string;
  sourceScope: "Repository Scanner" | "n8n Blueprint Inspector";
  payload?: unknown;
  instruction?: string;
}

function summarizeValue(val: unknown, depth = 0): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim().slice(0, 4000);
  if (typeof val === "number" || typeof val === "boolean") return String(val);
  if (depth > 4) return "[truncated]";

  if (Array.isArray(val)) {
    if (val.length === 0) return "[] (0 items)";
    const slice = val.slice(0, 25).map((item, idx) => {
      const line = summarizeValue(item, depth + 1).replace(/\s+/g, " ").trim();
      return `  ${idx + 1}. ${line}`;
    });
    if (val.length > 25) slice.push(`  ... (${val.length - 25} more items)`);
    return slice.join("\n");
  }

  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>).filter(
      ([k, v]) => v !== undefined && typeof v !== "function"
    );
    if (entries.length === 0) return "{}";
    return entries
      .slice(0, 30)
      .map(([k, v]) => {
        const rendered = summarizeValue(v, depth + 1);
        if (rendered.includes("\n")) {
          return `${k}:\n${rendered}`;
        }
        return `${k}: ${rendered}`;
      })
      .join("\n");
  }

  return String(val);
}

export default function AiScanSummaryCard({
  title,
  subtitle = "Structured context ready for AI assistants & autonomous agents",
  sourceScope,
  payload,
  instruction = "Analyze the findings below, prioritize security risks, and propose concrete, minimal fixes without introducing new secrets or unsafe patterns.",
}: AiScanSummaryCardProps) {
  const [copied, setCopied] = useState(false);

  const summaryText = useMemo(() => {
    const body = payload ? summarizeValue(payload) : "No scan payload captured yet.";
    return [
      `REPOGUARD ${sourceScope.toUpperCase()} SUMMARY FOR AI / AGENTS`,
      "============================================================",
      `Scope: ${sourceScope}`,
      `Generated: ${new Date().toISOString()}`,
      "",
      "[SCAN OUTPUT & FINDINGS]",
      body,
      "",
      "[AGENT INSTRUCTION]",
      instruction,
    ].join("\n");
  }, [sourceScope, payload, instruction]);

  async function handleCopy() {
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        throw new Error("no clipboard api");
      }
    } catch {
      const ta = document.createElement("textarea");
      ta.value = summaryText;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <section
      className="w-full mt-6 rounded-2xl p-5 md:p-6 border border-white/20 shadow-xl backdrop-blur-xl"
      style={{
        backgroundColor: "rgba(15, 23, 42, 0.52)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
          <div>
            <h2 className="text-base font-semibold text-white leading-tight">{title}</h2>
            <p className="text-xs text-white/75 mt-0.5">{subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="top-circle-btn px-3.5 h-9 inline-flex items-center gap-2 text-xs font-medium text-white cursor-pointer shrink-0"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span>Copied for AI</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy Summary for AI</span>
            </>
          )}
        </button>
      </div>

      <pre
        className="w-full h-56 overflow-auto rounded-xl border border-white/15 p-4 text-xs font-mono text-white/95 whitespace-pre-wrap break-words leading-relaxed"
        style={{
          backgroundColor: "rgba(10, 15, 29, 0.72)",
        }}
      >
        {summaryText}
      </pre>
    </section>
  );
}
