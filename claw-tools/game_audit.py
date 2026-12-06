#!/usr/bin/env python3
"""game_audit.py: static baseline audit for a CLAW web game (three.js / canvas / claw-kit / claw-core).

    python3 game_audit.py <game_dir> [--json] [--md report.md]

What it is: a fast lint over source text that catches missing plumbing (auto-pause, safe areas,
audio unlock, CSP, secrets, XSS sinks, lockfile, credits...). Exit 1 if any FAIL.
What it is NOT: proof of behaviour. A PASS means "the hook exists", not "it works". The manual
checks in references/baseline-checklist.md and the Playwright smoke run cover behaviour.

Severity: FAIL = MUST item missing (ship blocker). WARN = SHOULD item missing or a risky pattern.
INFO = measurement only. IDs map to references/baseline-checklist.md.
"""
from __future__ import annotations

__version__ = "1.1.0"  # canonical copy: CLAWGames/claw-tools; skill bundles a copy

import argparse
import json
import os
import re
import sys

SKIP_DIRS = {"node_modules", ".git", "dist", "build", ".vite", "coverage", "qa", "vendor", "vendored",
             "third_party", ".cache", "android", "ios"}
SRC_EXT = {".js", ".mjs", ".ts", ".tsx", ".jsx", ".html", ".css", ".json", ".vue", ".svelte"}
SECRET_SCAN_EXTRA = {"dist", "build"}  # built output ships to players: scan it for secrets too

SECRET_PATTERNS = [
    ("AWS access key", re.compile(r"AKIA[0-9A-Z]{16}")),
    ("private key block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----")),
    ("Stripe live secret", re.compile(r"sk_live_[0-9A-Za-z]{10,}")),
    ("GitHub token", re.compile(r"gh[pousr]_[A-Za-z0-9]{36,}")),
    ("Slack token", re.compile(r"xox[baprs]-[A-Za-z0-9-]{10,}")),
    ("OpenAI/Anthropic-style key", re.compile(r"\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}")),
    ("Supabase service_role key", re.compile(r"service_role|c2VydmljZV9yb2xl")),
]


def walk(root, skip):
    for dp, dns, fns in os.walk(root):
        dns[:] = [d for d in dns if d not in skip and not d.startswith(".")]
        for fn in fns:
            yield os.path.join(dp, fn)


def read(path, limit=2_000_000):
    try:
        if os.path.getsize(path) > limit:
            return ""
        with open(path, encoding="utf-8", errors="ignore") as f:
            return f.read()
    except OSError:
        return ""


class Audit:
    def __init__(self, root, exclude=()):
        self.root = os.path.abspath(root)
        self.results = []
        self.files = {}
        self.skipped_vendor = []
        skip = SKIP_DIRS | set(exclude)
        for p in walk(self.root, skip):
            rel = os.path.relpath(p, self.root)
            if os.path.splitext(p)[1] not in SRC_EXT or p.endswith("package-lock.json"):
                continue
            # Vendored/minified engines (three, melonJS, Phaser...) contain visibilitychange, eval, etc.
            # Counting them would PASS hooks the game itself never wires, so they are left out.
            if re.search(r"[-.]min\.js$", p) or os.path.getsize(p) > 300_000:
                self.skipped_vendor.append(rel)
                continue
            self.files[rel] = read(p)
        self.code = {k: v for k, v in self.files.items() if os.path.splitext(k)[1] in {".js", ".mjs", ".ts", ".tsx", ".jsx", ".html", ".vue", ".svelte"}}
        self.css = {k: v for k, v in self.files.items() if k.endswith((".css", ".html"))}
        self.all_text = "\n".join(self.files.values())
        self.code_text = "\n".join(self.code.values())

    def add(self, cid, sev, title, detail=""):
        self.results.append({"id": cid, "severity": sev, "title": title, "detail": detail})

    def has(self, pattern, text=None, flags=re.I):
        return re.search(pattern, self.all_text if text is None else text, flags) is not None

    def where(self, pattern, files, flags=0, max_hits=5):
        hits = []
        rx = re.compile(pattern, flags)
        for name, txt in files.items():
            for i, line in enumerate(txt.splitlines(), 1):
                if rx.search(line):
                    hits.append(f"{name}:{i}")
                    if len(hits) >= max_hits:
                        return hits
        return hits

    # ------------------------------------------------------------------ checks
    def run(self):
        html = {k: v for k, v in self.files.items() if k.endswith(".html")}
        index = next((k for k in html if os.path.basename(k) == "index.html"), None)
        uses_kit = self.has(r"claw-kit|createSettings|createAudio|createLoop|initCrashReport")
        uses_webgl = self.has(r"WebGLRenderer|getContext\(\s*['\"]webgl2?['\"]|from ['\"]three", self.code_text)

        # --- shell / mobile web
        if not index:
            self.add("S1", "FAIL", "No index.html entry point found")
        else:
            idx = html[index]
            vp = re.search(r'<meta[^>]+name=["\']viewport["\'][^>]*>', idx, re.I)
            if not vp:
                self.add("S2", "FAIL", "No viewport meta in index.html (mobile layout/zoom broken)")
            else:
                self.add("S2", "PASS", "Viewport meta present")
                if "viewport-fit=cover" not in vp.group(0):
                    self.add("S3", "WARN", "viewport-fit=cover missing (needed for env(safe-area-inset-*) on notched iPhones)")
        self.add("S4", "PASS" if self.has(r"env\(\s*safe-area-inset") else "WARN",
                 "Safe-area insets used for HUD/controls" if self.has(r"env\(\s*safe-area-inset") else
                 "No env(safe-area-inset-*) found: HUD/buttons may sit under the notch/home indicator")
        self.add("S5", "PASS" if self.has(r"touch-action\s*:\s*(none|manipulation)") else "WARN",
                 "touch-action set" if self.has(r"touch-action\s*:\s*(none|manipulation)") else
                 "No touch-action: none|manipulation on the game surface (double-tap zoom / pan steals input)")
        self.add("S6", "PASS" if self.has(r"overscroll-behavior") else "WARN",
                 "overscroll-behavior set" if self.has(r"overscroll-behavior") else
                 "No overscroll-behavior (pull-to-refresh / rubber-band can interrupt play)")

        # --- core loop
        if self.has(r"visibilitychange|pagehide|document\.hidden", self.code_text):
            self.add("C1", "PASS", "Auto-pause hook present (visibilitychange/pagehide)")
        else:
            self.add("C1", "FAIL", "No visibilitychange/pagehide handler: game keeps running (and playing audio) when backgrounded")
        pause_rx = r"paused\b|isPaused|pauseGame|togglePause|showPause|pauseMenu|setPaused|[\"']pause[d]?[\"']"
        self.add("C2", "PASS" if self.has(pause_rx, self.code_text) else "FAIL",
                 "Pause state referenced" if self.has(pause_rx, self.code_text) else "No pause state found (MUST: pause from any gameplay moment)")
        if self.has(r"localStorage|indexedDB", self.code_text):
            files_ls = [k for k, v in self.code.items() if re.search(r"localStorage|indexedDB", v)]
            unguarded = [k for k in files_ls if not re.search(r"\btry\s*\{", self.code[k])]
            if unguarded and not uses_kit:
                self.add("C3", "WARN", "Storage used without try/catch in some files (private mode / quota throws)", ", ".join(unguarded[:5]))
            else:
                self.add("C3", "PASS", "Storage access guarded (try/catch or claw-kit store)")
            if not self.has(r"version|schema|SAVE_V|saveVersion", self.code_text):
                self.add("C4", "WARN", "No save-schema version key found (old saves will break new builds)")
            else:
                self.add("C4", "PASS", "Save schema version referenced")
        else:
            self.add("C3", "INFO", "No persistent storage detected (fine for arcade minigames without progress)")

        # --- audio
        if self.has(r"AudioContext|webkitAudioContext|new Audio\(|Howl|createAudio", self.code_text):
            if self.has(r"\.resume\(\)|unlock|createAudio", self.code_text):
                self.add("A1", "PASS", "Audio unlock path present (resume/unlock or claw-kit createAudio)")
            else:
                self.add("A1", "WARN", "Audio used but no resume()/unlock: iOS Safari stays silent until a user gesture (use touchend/click, not touchstart)")
            if self.has(r"music.{0,40}(volume|gain)|(volume|gain).{0,40}music|sfxVolume|musicVolume|createSettings", self.code_text):
                self.add("A2", "PASS", "Separate music/SFX volume found")
            else:
                self.add("A2", "WARN", "No separate music/SFX volume controls detected")
        else:
            self.add("A1", "INFO", "No audio detected")

        # --- visual accessibility
        self.add("V1", "PASS" if self.has(r"prefers-reduced-motion") else "WARN",
                 "prefers-reduced-motion respected" if self.has(r"prefers-reduced-motion") else
                 "prefers-reduced-motion never checked (screen shake / parallax / flashes need a reduce option)")
        hex_hits = []
        for name, txt in self.files.items():
            base = os.path.basename(name).lower()
            if any(t in base for t in ("token", "theme", "palette", "colors")) or name.endswith(".json"):
                continue
            hex_hits += re.findall(r"#[0-9a-fA-F]{6}\b|0x[0-9a-fA-F]{6}\b", txt)
        has_tokens = any(re.search(r"token|theme|palette", os.path.basename(n), re.I) and n.endswith((".json", ".css", ".js")) for n in self.files)
        self.add("V2", "INFO" if (len(hex_hits) <= 15 or not has_tokens) else "WARN",
                 f"{len(hex_hits)} hard-coded colour literals outside token/theme files",
                 ("Literals bypass the existing token file: route them through tokens" if has_tokens else
                  "No token file yet: create one with claw-color-system before adding more colours") if len(hex_hits) > 15 else "")

        # --- performance / robustness
        if uses_webgl:
            self.add("P1", "PASS" if self.has(r"webglcontextlost", self.code_text) else "WARN",
                     "WebGL context-loss handled" if self.has(r"webglcontextlost", self.code_text) else
                     "No webglcontextlost handler: iOS can drop the GL context on memory pressure/backgrounding")
            pr = self.where(r"setPixelRatio\(\s*(window\.)?devicePixelRatio\s*\)", self.code)
            self.add("P2", "WARN" if pr else "PASS",
                     "Uncapped devicePixelRatio (3x on iPhone = 2.25x the pixels of 2x)" if pr else "Pixel ratio not set raw (capped or default)",
                     ", ".join(pr))
        if self.has(r"window\.onerror|addEventListener\(\s*['\"](error|unhandledrejection)['\"]|initCrashReport", self.code_text):
            self.add("P3", "PASS", "Global error handling present")
        else:
            self.add("P3", "WARN", "No global error/unhandledrejection handler (crashes are silent; OWASP A10)")
        self.add("P4", "PASS" if self.has(r"requestAnimationFrame|createLoop|setAnimationLoop", self.code_text) else "WARN",
                 "rAF-driven loop" if self.has(r"requestAnimationFrame|createLoop|setAnimationLoop", self.code_text) else
                 "No requestAnimationFrame/setAnimationLoop found (setInterval loops drift and drain battery)")

        # --- security
        secret_hits = []
        for p in walk(self.root, SKIP_DIRS - SECRET_SCAN_EXTRA):
            if os.path.splitext(p)[1] not in SRC_EXT | {".env", ".txt", ".map", ""}:
                continue
            txt = read(p)
            for label, rx in SECRET_PATTERNS:
                m = rx.search(txt)
                if m:
                    secret_hits.append(f"{label} in {os.path.relpath(p, self.root)}")
        if any(os.path.basename(p) == ".env" for p in walk(self.root, {"node_modules", ".git"})):
            gi = read(os.path.join(self.root, ".gitignore"))
            if ".env" not in gi:
                secret_hits.append(".env present and not in .gitignore")
        self.add("X1", "FAIL" if secret_hits else "PASS",
                 "Possible secrets in shippable files" if secret_hits else "No secret patterns found", "; ".join(secret_hits[:6]))
        ev = self.where(r"(?<![\w$.])eval\s*\(|new\s+Function\s*\(", self.code)  # $eval/page.eval are Playwright, not eval
        self.add("X2", "FAIL" if ev else "PASS", "eval/new Function used (code injection; blocks strict CSP)" if ev else "No eval/new Function", ", ".join(ev))
        ih = []
        for name, txt in self.code.items():
            for i, line in enumerate(txt.splitlines(), 1):
                m = re.search(r"\.innerHTML\s*\+?=\s*(.+)$", line)
                if not m:
                    continue
                rhs = m.group(1).strip().rstrip(";").strip()
                literal = re.fullmatch(r"(\"[^\"]*\"|'[^']*'|`[^`$]*`)", rhs) is not None
                if not literal:
                    ih.append(f"{name}:{i}")
        ih = ih[:5]
        self.add("X3", "WARN" if ih else "PASS",
                 "innerHTML assigned from non-literal: XSS risk if it ever holds player names/remote data (use textContent)" if ih else "No dynamic innerHTML sinks",
                 ", ".join(ih))
        csp = self.has(r"Content-Security-Policy")
        self.add("X4", "PASS" if csp else "WARN",
                 "CSP declared" if csp else "No Content-Security-Policy (meta tag works on GitHub Pages; headers file on Netlify/Vercel/Cloudflare)")
        cdn = self.where(r"<script[^>]+src=[\"']https?://", {k: v for k, v in self.files.items() if k.endswith(".html")})
        no_sri = [h for h in cdn if "integrity=" not in self.files[h.split(":")[0]].splitlines()[int(h.split(":")[1]) - 1]]
        self.add("X5", "WARN" if no_sri else "PASS",
                 "CDN <script> without integrity= (supply chain, OWASP A03): vendor it or add SRI" if no_sri else "No unpinned CDN scripts",
                 ", ".join(no_sri))
        http = self.where(r"[\"']http://(?!localhost|127\.0\.0\.1)", self.code)
        self.add("X6", "WARN" if http else "PASS", "Plain http:// URLs (mixed content blocked on https)" if http else "No http:// asset URLs", ", ".join(http))
        pkg_path = os.path.join(self.root, "package.json")
        try:
            pkg = json.loads(read(pkg_path) or "{}") if os.path.exists(pkg_path) else None
        except ValueError:
            pkg = {}
        if pkg is not None and (pkg.get("dependencies") or pkg.get("devDependencies")):
            lock = any(os.path.exists(os.path.join(self.root, f)) for f in ("package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb", "bun.lock"))
            self.add("X7", "PASS" if lock else "WARN", "Lockfile committed" if lock else "package.json without lockfile (non-reproducible installs, OWASP A03)")
        if self.has(r"leaderboard|highscore|submitScore|insert\(.{0,40}score", self.code_text):
            self.add("X8", "WARN", "Score submission detected: confirm server-side validation + rate limiting (client values are forgeable)",
                     ", ".join(self.where(r"leaderboard|submitScore|insert\(.{0,40}score", self.code, re.I)))

        # --- legal / records
        names = {f.lower() for f in os.listdir(self.root)}
        cred = any(n.startswith(("credits", "assets", "attribution", "third_party", "licenses", "notice")) for n in names)
        self.add("L1", "PASS" if cred else "WARN", "Credits/asset-license file present" if cred else
                 "No CREDITS/ASSETS/LICENSES file (track font, audio, model and AI-asset provenance)")
        self.add("L2", "PASS" if "game_baseline.md" in names else "WARN",
                 "GAME_BASELINE.md record present" if "game_baseline.md" in names else "No GAME_BASELINE.md (copy the template; record manual checks)")
        if self.has(r"(?<![\w.])gtag\(|google-analytics|googletagmanager|mixpanel|amplitude\.com|@amplitude/|posthog|segment\.com|(?<![\w.])fbq\(", self.code_text, flags=0):  # case-sensitive: createSvgTag( is not gtag(
            self.add("L3", "WARN", "Analytics/tracking detected: needs a privacy notice; if the audience includes under-13s, COPPA applies (no behavioural tracking without verifiable parental consent)")
        return self

    def apply_profile(self, profile):
        """minigame profile (claw-core arcade minigames, no progression): persistence/settings items
        that only matter for full games drop to INFO."""
        if profile == "embedded":
            # A game running inside a host app (e.g. a CLAWGames sub-game): the shell, security headers,
            # lockfile and credits belong to the host. Audit the host separately.
            for r in self.results:
                if r["id"] in {"S1", "S2", "S3", "S4", "S5", "S6", "X4", "X5", "X7", "L1", "L3", "P3"} and r["severity"] in ("FAIL", "WARN"):
                    r["severity"], r["detail"] = "INFO", "host app's responsibility (embedded profile): audit the host"
        if profile == "minigame":
            for r in self.results:
                if r["id"] in {"A2", "C4", "L2"} and r["severity"] == "WARN":
                    r["severity"], r["detail"] = "INFO", "not required for minigame profile"
        return self

    def apply_accepts(self):
        """GAME_BASELINE.md lines like `accept: C1 - engine pauses on blur (melonJS me.sys.pauseOnBlur)`
        downgrade that check to ACCEPTED. Exceptions must carry a reason; bare IDs are ignored."""
        rec = read(os.path.join(self.root, "GAME_BASELINE.md"))
        acc = {m.group(1): m.group(2).strip() for m in
               re.finditer(r"^\s*[-*]?\s*accept:\s*([A-Z]\d+)\s*[-\u2014:]\s*(\S.{5,})$", rec, re.M | re.I)}
        for r in self.results:
            if r["id"] in acc and r["severity"] in ("FAIL", "WARN"):
                r["severity"], r["detail"] = "ACCEPTED", f"accepted: {acc[r['id']]}"
        return self

    def summary(self):
        c = {s: sum(1 for r in self.results if r["severity"] == s) for s in ("FAIL", "WARN", "ACCEPTED", "PASS", "INFO")}
        return c

    def markdown(self):
        c = self.summary()
        out = [f"# Baseline audit: {os.path.basename(self.root)}", "",
               f"**{c['FAIL']} FAIL · {c['WARN']} WARN · {c['ACCEPTED']} ACCEPTED · {c['PASS']} PASS · {c['INFO']} INFO** (static heuristics; PASS = hook exists, not proof it works)", "",
               "| ID | Result | Check | Where |", "|---|---|---|---|"]
        order = {"FAIL": 0, "WARN": 1, "ACCEPTED": 2, "INFO": 3, "PASS": 4}
        for r in sorted(self.results, key=lambda r: (order[r["severity"]], r["id"])):
            out.append(f"| {r['id']} | {r['severity']} | {r['title']} | {r['detail'].replace('|', '/')} |")
        if self.skipped_vendor:
            out += ["", f"Skipped as vendored/minified (not counted toward hooks; still secret-scanned): {', '.join(self.skipped_vendor[:8])}"
                    + (" ..." if len(self.skipped_vendor) > 8 else "")]
        return "\n".join(out) + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("game_dir")
    ap.add_argument("--version", action="version", version=f"game_audit {__version__}")
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--md", help="also write the markdown report here")
    ap.add_argument("--profile", choices=["full", "minigame", "embedded"], default="full",
                    help="full = standalone game with progression (default); minigame = claw-core arcade minigame; embedded = game hosted inside an app shell such as CLAWGames")
    ap.add_argument("--exclude", action="append", default=[], help="extra directory name to skip (repeatable), e.g. --exclude lib")
    a = ap.parse_args(argv)
    if not os.path.isdir(a.game_dir):
        print(f"not a directory: {a.game_dir}", file=sys.stderr)
        return 2
    au = Audit(a.game_dir, a.exclude).run().apply_profile(a.profile).apply_accepts()
    if a.json:
        print(json.dumps({"summary": au.summary(), "results": au.results}, indent=2))
    else:
        print(au.markdown())
    if a.md:
        with open(a.md, "w") as f:
            f.write(au.markdown())
    return 1 if au.summary()["FAIL"] else 0


if __name__ == "__main__":
    sys.exit(main())
