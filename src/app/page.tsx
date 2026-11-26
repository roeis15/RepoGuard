"use client";

import Link from "next/link";
import { ShieldCheck, Network, ShieldAlert, History, ArrowUpRight } from "lucide-react";

export default function HomePage() {
  const scanners = [
    {
      href: "/scanner",
      label: "01 · CODE & INFRASTRUCTURE",
      title: "Repository Scanner",
      subtitle: "Gitleaks, Trivy & Semgrep",
      accent: "text-sky-400",
      icon: ShieldCheck,
    },
    {
      href: "/n8n",
      label: "02 · WORKFLOW SECURITY",
      title: "n8n Blueprint Inspector",
      subtitle: "Workflow JSON & Secrets Audit",
      accent: "text-purple-400",
      icon: Network,
    },
    {
      href: "/sandbox",
      label: "03 · QUARANTINE TRIAGE",
      title: "Quarantine Sandbox",
      subtitle: "Drafts Isolation & Approved Vault",
      accent: "text-emerald-400",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="relative w-full min-h-[calc(100vh-56px)] flex flex-col items-center justify-center py-8 px-6 select-none" dir="ltr">
      <div className="relative z-20 max-w-5xl w-full mx-auto flex flex-col items-center">
        <div className="text-center space-y-2 mb-10 md:mb-14 -translate-y-12 md:-translate-y-16 pointer-events-none">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full hover-glass-chip text-[11px] font-mono tracking-widest uppercase card-text-crisp">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>Security Defense Suite</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight card-text-crisp">
            RepoGuard Security
          </h1>

          <p className="text-sm sm:text-base opacity-90 max-w-lg mx-auto font-medium card-text-crisp">
            Local-first vulnerability scanning, workflow inspection, and quarantine triage.
          </p>
        </div>

        <div className="relative z-30 grid grid-cols-1 md:grid-cols-3 gap-5 w-full translate-y-4 md:translate-y-6">
          {scanners.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="scanner-card-link rounded-3xl p-6 min-h-[195px] flex flex-col justify-between group cursor-pointer pointer-events-auto"
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[11px] font-mono font-semibold tracking-wider ${item.accent}`}>
                    {item.label}
                  </span>
                  <div className="w-10 h-10 rounded-2xl bg-slate-500/15 border border-current/15 flex items-center justify-center transition-all duration-200 group-hover:scale-110">
                    <Icon className="w-5 h-5" />
                  </div>
                </div>

                <div className="space-y-1 my-2">
                  <div className="text-xl font-extrabold tracking-tight card-text-crisp group-hover:translate-x-1 transition-transform duration-200">
                    {item.title}
                  </div>
                  <div className="text-xs opacity-85 font-mono font-medium card-text-crisp">
                    {item.subtitle}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs font-bold card-text-crisp pt-3 border-t border-current/15 group-hover:border-current/35 transition-colors">
                  <span>Open Scanner</span>
                  <ArrowUpRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1 group-hover:-translate-y-1" />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="relative z-30 flex justify-center mt-7 translate-y-4 md:translate-y-6">
          <Link
            href="/scanner#history"
            className="hover-glass-box px-6 py-2.5 rounded-2xl inline-flex items-center gap-2.5 card-text-crisp group"
          >
            <History className="w-4 h-4 group-hover:scale-105 transition-transform" />
            <span className="text-xs font-bold tracking-tight">Scan History</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-85 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
