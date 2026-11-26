import json
import os
import re
import shutil
import subprocess
import uuid
from pathlib import Path
from typing import Any, Dict, List

import httpx
import psutil
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="RepoGuard Enterprise Backend", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:8000", "http://127.0.0.1:8000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DRAFTS_DIR = Path(os.getenv("REPOGUARD_DRAFTS_DIR", "/tmp/repoguard-drafts"))
APPROVED_DIR = Path(os.getenv("REPOGUARD_APPROVED_DIR", "/tmp/repoguard-approved"))
REPORTS_DIR = Path(os.getenv("REPOGUARD_REPORTS_DIR", "/tmp/repoguard-reports"))
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.1")

for d in (DRAFTS_DIR, APPROVED_DIR, REPORTS_DIR):
    d.mkdir(parents=True, exist_ok=True)


class RepoScanRequest(BaseModel):
    target_path: str
    run_gitleaks: bool = True
    run_trivy: bool = True
    run_semgrep: bool = True


class N8nInspectRequest(BaseModel):
    workflow: Dict[str, Any]


class SandboxSanitizeRequest(BaseModel):
    filename: str
    code: str
    approve_to_approved: bool = False
    use_ollama: bool = False


class SandboxTriageRequest(BaseModel):
    draft_subdir: str = ""


class SandboxApplyRequest(BaseModel):
    drop_files: List[str] = []
    promote_files: List[str] = []


DANGEROUS_PATTERNS: List[tuple[str, str, str]] = [
    (r"\bos\.system\s*\(", "HIGH", "Direct os.system call executing a system command"),
    (r"\bsubprocess\.(Popen|run|call|check_output)\b.*\bshell\s*=\s*True", "CRITICAL", "Unsafe subprocess execution with shell=True"),
    (r"\beval\s*\(|\bexec\s*\(", "CRITICAL", "Dynamic code execution via eval/exec"),
    (r"\bpickle\.loads?\s*\(", "HIGH", "Unsafe pickle deserialization (potential RCE)"),
    (r"(api[_-]?key|secret[_-]?key|password|token)\s*=\s*['\"][^'\"]{8,}['\"]", "HIGH", "Suspected hardcoded secret or API key"),
    (r"\brm\s+-rf\s+[/~]", "CRITICAL", "Dangerous recursive deletion command (rm -rf)"),
]


def check_resources() -> Dict[str, Any]:
    cpu = psutil.cpu_percent(interval=0.2)
    mem = psutil.virtual_memory().percent
    return {"cpu_percent": cpu, "memory_percent": mem, "throttled": cpu > 88 or mem > 90}


def run_cmd(cmd: List[str], timeout: int = 180) -> Dict[str, Any]:
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=timeout)
        return {
            "returncode": proc.returncode,
            "stdout": proc.stdout[-4000:],
            "stderr": proc.stderr[-4000:],
        }
    except FileNotFoundError:
        return {"returncode": -1, "stdout": "", "stderr": f"Tool not found: {cmd[0]}"}
    except subprocess.TimeoutExpired:
        return {"returncode": -2, "stdout": "", "stderr": "Command timed out"}


def resolve_draft_target(subdir: str) -> Path:
    base = DRAFTS_DIR.resolve()
    if not subdir.strip():
        return base
    candidate = (base / subdir.strip().lstrip("/")).resolve()
    if candidate != base and base not in candidate.parents:
        raise HTTPException(status_code=400, detail="Path must remain strictly inside drafts directory")
    if not candidate.exists() or not candidate.is_dir():
        raise HTTPException(status_code=400, detail="Draft directory does not exist")
    return candidate


def resolve_draft_file(rel_or_name: str) -> Path:
    base = DRAFTS_DIR.resolve()
    candidate = (base / rel_or_name.lstrip("/")).resolve()
    if candidate == base or base not in candidate.parents:
        raise HTTPException(status_code=400, detail="Invalid file path inside drafts")
    if not candidate.exists() or not candidate.is_file():
        raise HTTPException(status_code=404, detail=f"File not found in drafts: {rel_or_name}")
    return candidate



def clean_old_reports(max_reports: int = 10, max_size_mb: int = 25):
    """Enforces a strict rolling history of max 10 scan reports and clears excess files to prevent storage bloat."""
    reports = sorted(list(REPORTS_DIR.glob("*.json")), key=lambda p: p.stat().st_mtime, reverse=True)
    for p in reports[max_reports:]:
        try:
            p.unlink(missing_ok=True)
        except Exception:
            pass

    # Total size check
    reports = sorted(list(REPORTS_DIR.glob("*.json")), key=lambda p: p.stat().st_mtime)
    total_size = sum(p.stat().st_size for p in reports) / (1024 * 1024)
    while total_size > max_size_mb and reports:
        oldest = reports.pop(0)
        try:
            oldest.unlink(missing_ok=True)
            total_size = sum(p.stat().st_size for p in reports) / (1024 * 1024)
        except Exception:
            break

@app.get("/scans/recent")
def get_recent_scans():
    reports = sorted(list(REPORTS_DIR.glob("*.json")), key=lambda p: p.stat().st_mtime, reverse=True)[:10]
    items = []
    for p in reports:
        try:
            items.append({
                "filename": p.name,
                "timestamp": p.stat().st_mtime,
                "size_kb": round(p.stat().st_size / 1024, 1),
            })
        except Exception:
            pass
    return {"recent_scans": items, "max_retained": 10}

@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "resources": check_resources(),
        "tools": {
            "gitleaks": shutil.which("gitleaks") is not None,
            "trivy": shutil.which("trivy") is not None,
            "docker": shutil.which("docker") is not None,
        },
        "paths": {
            "drafts": str(DRAFTS_DIR),
            "approved": str(APPROVED_DIR),
            "reports": str(REPORTS_DIR),
        },
    }


@app.post("/scan/repo")
def scan_repo(req: RepoScanRequest) -> Dict[str, Any]:
    res = check_resources()
    if res["throttled"]:
        raise HTTPException(status_code=429, detail={"message": "System resource threshold exceeded", "resources": res})

    target = Path(req.target_path).resolve()
    if not target.exists() or not target.is_dir():
        raise HTTPException(status_code=400, detail="Invalid target_path directory")

    scan_id = str(uuid.uuid4())[:8]
    results: Dict[str, Any] = {"scan_id": scan_id, "target": str(target), "resources": res, "engines": {}}

    if req.run_gitleaks:
        report_file = REPORTS_DIR / f"gitleaks-{scan_id}.json"
        cmd = [
            "gitleaks",
            "detect",
            "--source",
            str(target),
            "--no-git",
            "--max-target-megabytes",
            "5",
            "--report-format",
            "json",
            "--report-path",
            str(report_file),
        ]
        exec_info = run_cmd(cmd)
        findings_count = 0
        if report_file.exists():
            try:
                data = json.loads(report_file.read_text(encoding="utf-8", errors="ignore"))
                findings_count = len(data) if isinstance(data, list) else 0
            except Exception:
                findings_count = 0
        clean_old_reports()
        results["engines"]["gitleaks"] = {
            "report_path": str(report_file),
            "findings_count": findings_count,
            **exec_info,
        }

    if req.run_trivy:
        trivy_cmd = [
            "trivy",
            "fs",
            "--severity",
            "HIGH,CRITICAL",
            "--scanners",
            "vuln,misconfig",
            "--skip-dirs",
            "node_modules,.terraform,.git",
            "--format",
            "json",
            str(target),
        ]
        results["engines"]["trivy"] = run_cmd(trivy_cmd, timeout=240)

    if req.run_semgrep:
        semgrep_cmd = [
            "docker",
            "run",
            "--rm",
            "-v",
            f"{target}:/src:ro",
            "semgrep/semgrep",
            "semgrep",
            "--config",
            "auto",
            "--metrics=off",
            "--exclude",
            "node_modules",
            "--exclude",
            ".terraform",
            "--json",
            "/src",
        ]
        results["engines"]["semgrep"] = run_cmd(semgrep_cmd, timeout=240)

    return results


@app.post("/inspect/n8n")
def inspect_n8n(req: N8nInspectRequest) -> Dict[str, Any]:
    nodes = req.workflow.get("nodes")
    if not isinstance(nodes, list):
        raise HTTPException(status_code=400, detail="Workflow JSON must contain a 'nodes' list")

    high_risk_types = {
        "n8n-nodes-base.executeCommand",
        "n8n-nodes-base.ssh",
        "n8n-nodes-base.httpRequest",
        "n8n-nodes-base.code",
        "n8n-nodes-base.function",
        "n8n-nodes-base.functionItem",
    }
    secret_pattern = re.compile(r"(api[_-]?key|secret|token|password|bearer|private[_-]?key)", re.IGNORECASE)

    findings: List[Dict[str, Any]] = []
    for node in nodes:
        if not isinstance(node, dict):
            continue
        node_name = node.get("name", "unnamed")
        node_type = node.get("type", "")
        params = node.get("parameters", {})
        creds = node.get("credentials", {})

        if node_type in high_risk_types:
            findings.append({
                "node": node_name,
                "type": node_type,
                "severity": "HIGH",
                "reason": "High-privilege execution or external network node",
            })

        if creds:
            findings.append({
                "node": node_name,
                "type": node_type,
                "severity": "MEDIUM",
                "reason": f"References credentials: {list(creds.keys())}",
            })

        serialized = json.dumps(params)
        if secret_pattern.search(serialized):
            findings.append({
                "node": node_name,
                "type": node_type,
                "severity": "CRITICAL",
                "reason": "Potential hardcoded secret or token keyword in node parameters",
            })

    return {
        "nodes_count": len(nodes),
        "findings_count": len(findings),
        "risk_score": "HIGH" if any(f["severity"] == "CRITICAL" for f in findings) else ("MEDIUM" if findings else "LOW"),
        "findings": findings,
    }


@app.post("/sandbox/triage")
def sandbox_triage(req: SandboxTriageRequest) -> Dict[str, Any]:
    target_dir = resolve_draft_target(req.draft_subdir)
    base_dir = DRAFTS_DIR.resolve()

    gitleaks_flagged_files: set[str] = set()
    gitleaks_available = shutil.which("gitleaks") is not None
    if gitleaks_available:
        report_file = REPORTS_DIR / f"triage-{uuid.uuid4().hex[:8]}.json"
        run_cmd([
            "gitleaks",
            "detect",
            "--source",
            str(target_dir),
            "--no-git",
            "--max-target-megabytes",
            "5",
            "--report-format",
            "json",
            "--report-path",
            str(report_file),
        ])
        if report_file.exists():
            try:
                rows = json.loads(report_file.read_text(encoding="utf-8", errors="ignore"))
                if isinstance(rows, list):
                    for row in rows:
                        f_path = row.get("File") or row.get("file")
                        if f_path:
                            try:
                                rel = str(Path(f_path).resolve().relative_to(base_dir))
                                gitleaks_flagged_files.add(rel)
                            except Exception:
                                gitleaks_flagged_files.add(str(Path(f_path).name))
            except Exception:
                pass

    safe_items: List[Dict[str, Any]] = []
    unsafe_items: List[Dict[str, Any]] = []

    files = sorted([p for p in target_dir.rglob("*") if p.is_file()])
    for fp in files:
        rel_path = str(fp.resolve().relative_to(base_dir))
        reasons: List[str] = []
        severity = "SAFE"

        if rel_path in gitleaks_flagged_files or fp.name in gitleaks_flagged_files:
            reasons.append("Gitleaks detected a potential secret, token, or key")
            severity = "HIGH"

        if fp.stat().st_size <= 2 * 1024 * 1024:
            content = fp.read_text(encoding="utf-8", errors="ignore")
            for pattern, sev, desc in DANGEROUS_PATTERNS:
                if re.search(pattern, content):
                    reasons.append(desc)
                    if sev == "CRITICAL":
                        severity = "CRITICAL"
                    elif severity != "CRITICAL":
                        severity = "HIGH"

        ext = fp.suffix.lower() or "no extension"
        if reasons:
            unsafe_items.append({
                "path": rel_path,
                "name": fp.name,
                "severity": severity,
                "reasons": reasons,
                "action_default": "DROP",
                "what_it_is": f"File ({ext}) flagged as risky in quarantine",
                "value_or_risk": "Recommended to drop without executing; rescue only after manual review.",
            })
        else:
            safe_items.append({
                "path": rel_path,
                "name": fp.name,
                "severity": "SAFE",
                "action_default": "PROMOTE",
                "what_it_is": f"File ({ext}) passed static rules and Gitleaks with no findings",
                "value_or_risk": "Safe to promote to /tmp/repoguard-approved subject to your review.",
            })

    return {
        "draft_dir": str(target_dir),
        "approved_dir": str(APPROVED_DIR),
        "total_items": len(files),
        "safe_count": len(safe_items),
        "unsafe_count": len(unsafe_items),
        "safe_items": safe_items,
        "unsafe_items": unsafe_items,
    }


@app.post("/sandbox/apply")
def sandbox_apply(req: SandboxApplyRequest) -> Dict[str, Any]:
    dropped: List[str] = []
    promoted: List[str] = []
    approved_base = APPROVED_DIR.resolve()

    promote_set = set(req.promote_files)
    drop_set = set(req.drop_files) - promote_set

    for rel in sorted(promote_set):
        src = resolve_draft_file(rel)
        dest = (approved_base / rel).resolve()
        if dest != approved_base and approved_base not in dest.parents:
            raise HTTPException(status_code=400, detail="Invalid destination path")
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dest)
        src.unlink()
        promoted.append(rel)

    for rel in sorted(drop_set):
        src = resolve_draft_file(rel)
        src.unlink()
        dropped.append(rel)

    return {
        "dropped_count": len(dropped),
        "promoted_count": len(promoted),
        "dropped": dropped,
        "promoted": promoted,
        "approved_dir": str(APPROVED_DIR),
    }


@app.post("/sandbox/sanitize")
async def sandbox_sanitize(req: SandboxSanitizeRequest) -> Dict[str, Any]:
    safe_name = Path(req.filename).name
    if not safe_name:
        raise HTTPException(status_code=400, detail="Invalid filename")

    draft_path = DRAFTS_DIR / safe_name
    draft_path.write_text(req.code, encoding="utf-8")

    ollama_output = ""
    ollama_error = None
    if req.use_ollama:
        prompt = (
            "You are a DevSecOps code sanitizer. Review the following code for security risks "
            "(RCE, SQLi, SSRF, hardcoded secrets, unsafe eval/exec/pickle) and return a cleaned, safer version "
            "plus a concise bulleted list of fixes.\n\nCODE:\n" + req.code
        )
        try:
            async with httpx.AsyncClient(timeout=60.0) as client:
                resp = await client.post(
                    f"{OLLAMA_URL}/api/generate",
                    json={"model": OLLAMA_MODEL, "prompt": prompt, "stream": False},
                )
                resp.raise_for_status()
                ollama_output = resp.json().get("response", "")
        except Exception as exc:
            ollama_error = str(exc)

    approved_path = None
    if req.approve_to_approved:
        approved_path = APPROVED_DIR / safe_name
        approved_path.write_text(req.code, encoding="utf-8")

    return {
        "draft_file": str(draft_path),
        "approved_file": str(approved_path) if approved_path else None,
        "ollama_model": OLLAMA_MODEL,
        "ollama_response": ollama_output,
        "ollama_error": ollama_error,
    }


FRONTEND_OUT_DIR = Path(
    os.getenv("REPOGUARD_FRONTEND_DIR", str(Path(__file__).resolve().parents[2] / "out"))
)


@app.get("/{full_path:path}")
def serve_frontend(full_path: str):
    if not FRONTEND_OUT_DIR.exists():
        raise HTTPException(status_code=404, detail="Frontend build not found")

    clean_path = full_path.strip("/")
    base = FRONTEND_OUT_DIR.resolve()

    if not clean_path:
        index_file = base / "index.html"
        if index_file.is_file():
            return FileResponse(index_file)

    candidate = (base / clean_path).resolve()
    if candidate == base or base in candidate.parents:
        if candidate.is_file():
            return FileResponse(candidate)
        html_candidate = (base / f"{clean_path}.html").resolve()
        if html_candidate.is_file() and base in html_candidate.parents:
            return FileResponse(html_candidate)
        dir_index = candidate / "index.html"
        if dir_index.is_file():
            return FileResponse(dir_index)

    fallback = base / "index.html"
    if fallback.is_file():
        return FileResponse(fallback)
    raise HTTPException(status_code=404, detail="Not found")
