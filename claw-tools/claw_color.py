#!/usr/bin/env python3
"""claw_color.py: CLAW color system toolkit. Pure Python 3.8+, no dependencies.

Subcommands
  contrast FG BG                    WCAG 2.x contrast ratio + pass/fail table
  simulate HEX [HEX ...]            Machado 2009 CVD simulation (protan/deutan/tritan)
  scale HEX [--name N]              11-step OKLCH tonal scale (50..950), gamut-mapped to sRGB
  theme SEED [--accent HEX] [-o tokens.json] [--css out.css]
                                    Light + dark role theme in DTCG 2025.10 format, auto-fixed to pass checks
  check TOKENS.json [--min-de 0.08] [--strict]
                                    Contrast, CVD distinctness, gamut. Exit 1 on any FAIL (CI gate)
  css TOKENS.json [-o out.css] [--js out.js]
                                    Export CSS custom properties (+ optional ES module)
  simulate-image PNG [PNG ...] [--out-dir qa/cvd]
                                    CVD + grayscale versions of screenshots (needs Pillow)

Standards used (see references/standards.md for sources):
  - WCAG 2.2 SC 1.4.3 (4.5:1 text, 3:1 large text), 1.4.11 (3:1 non-text UI), 1.4.6 AAA (7:1 / 4.5:1)
  - Relative luminance per WCAG 2.x (sRGB linearization, 0.04045 threshold)
  - OKLab / OKLCH per Ottosson (2020), same as CSS Color 4
  - CVD simulation: Machado, Oliveira & Fernandes 2009, severity 1.0 (dichromacy, worst case)
  - Tokens: Design Tokens Community Group format 2025.10 (color module)

Thresholds that are engineering heuristics (not standards) are marked HEURISTIC.
"""
from __future__ import annotations

__version__ = "1.0.0"  # canonical copy: CLAWGames/claw-tools; skill bundles a copy

import argparse
import json
import math
import sys
from typing import Dict, List, Optional, Tuple

RGB = Tuple[float, float, float]

# ---------------------------------------------------------------- sRGB / WCAG

def hex_to_rgb(h: str) -> RGB:
    s = h.strip().lstrip("#")
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    if len(s) != 6 or any(c not in "0123456789abcdefABCDEF" for c in s):
        raise ValueError(f"bad hex color: {h!r}")
    return tuple(int(s[i:i + 2], 16) / 255.0 for i in (0, 2, 4))  # type: ignore


def rgb_to_hex(rgb: RGB) -> str:
    return "#" + "".join(f"{max(0, min(255, round(c * 255))):02x}" for c in rgb)


def srgb_to_linear(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def linear_to_srgb(c: float) -> float:
    return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1 / 2.4)) - 0.055


def rel_luminance(rgb: RGB) -> float:
    r, g, b = (srgb_to_linear(c) for c in rgb)
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contrast_ratio(fg: RGB, bg: RGB) -> float:
    l1, l2 = rel_luminance(fg), rel_luminance(bg)
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


# WCAG 2.2 minimums by use. "large" = >=18pt (24 CSS px) regular or >=14pt (~18.66 CSS px) bold.
REQUIRED = {
    "text": 4.5,        # SC 1.4.3 AA
    "large-text": 3.0,  # SC 1.4.3 AA
    "ui": 3.0,          # SC 1.4.11 AA: component boundaries/states, meaningful graphics (HUD icons, health bars)
    "text-aaa": 7.0,    # SC 1.4.6 AAA
    "advisory": 3.0,    # warn-only (e.g. decorative borders)
}

# ---------------------------------------------------------------- OKLab / OKLCH (Ottosson 2020)

def _cbrt(x: float) -> float:
    return math.copysign(abs(x) ** (1 / 3), x)


def linear_to_oklab(r: float, g: float, b: float) -> Tuple[float, float, float]:
    l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
    m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
    s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
    l_, m_, s_ = _cbrt(l), _cbrt(m), _cbrt(s)
    return (
        0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
        1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
        0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_,
    )


def oklab_to_linear(L: float, a: float, b: float) -> RGB:
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_ ** 3, m_ ** 3, s_ ** 3
    return (
        4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
        -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
        -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s,
    )


def rgb_to_oklab(rgb: RGB) -> Tuple[float, float, float]:
    return linear_to_oklab(*(srgb_to_linear(c) for c in rgb))


def rgb_to_oklch(rgb: RGB) -> Tuple[float, float, float]:
    L, a, b = rgb_to_oklab(rgb)
    C = math.hypot(a, b)
    H = math.degrees(math.atan2(b, a)) % 360 if C > 1e-6 else 0.0
    return L, C, H


def oklch_to_linear(L: float, C: float, H: float) -> RGB:
    h = math.radians(H)
    return oklab_to_linear(L, C * math.cos(h), C * math.sin(h))


def in_srgb_gamut(lin: RGB, eps: float = 1e-6) -> bool:
    return all(-eps <= c <= 1 + eps for c in lin)


def oklch_to_rgb(L: float, C: float, H: float) -> Tuple[RGB, bool]:
    """Return gamut-mapped sRGB and whether chroma had to be reduced.
    Mapping: hold L and H, binary-search the largest in-gamut chroma. Simpler than the
    CSS Color 4 MINDE algorithm; differences are small for UI colors."""
    L = max(0.0, min(1.0, L))
    lin = oklch_to_linear(L, C, H)
    if in_srgb_gamut(lin):
        return tuple(linear_to_srgb(max(0.0, min(1.0, c))) for c in lin), False  # type: ignore
    lo, hi = 0.0, C
    for _ in range(40):
        mid = (lo + hi) / 2
        if in_srgb_gamut(oklch_to_linear(L, mid, H)):
            lo = mid
        else:
            hi = mid
    lin = oklch_to_linear(L, lo, H)
    return tuple(linear_to_srgb(max(0.0, min(1.0, c))) for c in lin), True  # type: ignore


def delta_e_ok(a: RGB, b: RGB) -> float:
    la, lb = rgb_to_oklab(a), rgb_to_oklab(b)
    return math.dist(la, lb)

# ---------------------------------------------------------------- CVD simulation (Machado 2009, severity 1.0)

CVD = {
    "protan": ((0.152286, 1.052583, -0.204868),
               (0.114503, 0.786281, 0.099216),
               (-0.003882, -0.048116, 1.051998)),
    "deutan": ((0.367322, 0.860646, -0.227968),
               (0.280085, 0.672501, 0.047413),
               (-0.011820, 0.042940, 0.968881)),
    "tritan": ((1.255528, -0.076749, -0.178779),
               (-0.078411, 0.930809, 0.147602),
               (0.004733, 0.691367, 0.303900)),
}


def simulate(rgb: RGB, kind: str) -> RGB:
    if kind == "gray":
        y = rel_luminance(rgb)
        v = linear_to_srgb(y)
        return (v, v, v)
    m = CVD[kind]
    lin = [srgb_to_linear(c) for c in rgb]
    out = [sum(m[i][j] * lin[j] for j in range(3)) for i in range(3)]
    return tuple(linear_to_srgb(max(0.0, min(1.0, c))) for c in out)  # type: ignore

# ---------------------------------------------------------------- scales & themes

STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
# HEURISTIC lightness ladder (OKLCH L). Even perceptual steps, tuned so 600+ carries white text
# and 50-200 carry dark text at AA. Tune per brand; `check` is the gate, not this table.
L_LADDER = [0.975, 0.945, 0.890, 0.810, 0.715, 0.630, 0.545, 0.465, 0.385, 0.310, 0.240]
# HEURISTIC chroma taper: extremes carry less chroma so tints/shades don't look neon or muddy.
C_TAPER = [0.18, 0.32, 0.55, 0.80, 0.95, 1.00, 0.95, 0.85, 0.72, 0.60, 0.50]


def make_scale(seed_hex: str, chroma_cap: Optional[float] = None) -> Dict[int, dict]:
    L0, C0, H0 = rgb_to_oklch(hex_to_rgb(seed_hex))
    if chroma_cap is not None:
        C0 = min(C0, chroma_cap)
    out = {}
    for step, L, t in zip(STEPS, L_LADDER, C_TAPER):
        rgb, clipped = oklch_to_rgb(L, C0 * t, H0)
        Lr, Cr, Hr = rgb_to_oklch(rgb)
        out[step] = {"hex": rgb_to_hex(rgb), "oklch": [round(Lr, 4), round(Cr, 4), round(Hr if Cr > 1e-4 else H0, 2)],
                     "gamut_clipped": clipped}
    return out


def best_on_color(bg_hex: str) -> str:
    """Pick near-white or near-black text, whichever has higher contrast on bg."""
    bg = hex_to_rgb(bg_hex)
    light, dark = "#ffffff", "#0b0d10"
    return light if contrast_ratio(hex_to_rgb(light), bg) >= contrast_ratio(hex_to_rgb(dark), bg) else dark


def nudge_until(fg_hex: str, bg_hex: str, need: float, direction: Optional[int] = None) -> str:
    """Move fg lightness (OKLCH L, hue/chroma held) away from bg until ratio >= need."""
    fg, bg = hex_to_rgb(fg_hex), hex_to_rgb(bg_hex)
    if contrast_ratio(fg, bg) >= need:
        return fg_hex
    L, C, H = rgb_to_oklch(fg)
    Lb = rgb_to_oklch(bg)[0]
    d = direction if direction is not None else (1 if L >= Lb else -1)
    for _ in range(100):
        L = max(0.0, min(1.0, L + 0.01 * d))
        rgb, _ = oklch_to_rgb(L, C, H)
        if contrast_ratio(rgb, bg) >= need:
            return rgb_to_hex(rgb)
        if L in (0.0, 1.0):
            break
    return rgb_to_hex(rgb)


# Default semantic hues in OKLCH (HEURISTIC). Hue alone never separates red from green for
# protan/deutan players, so assign_bands() gives every role its own lightness band as well.
SEMANTIC_HUES = {"success": 150.0, "warning": 75.0, "danger": 27.0, "info": 245.0}
GAME_HUES = {"game-hazard": 30.0, "game-pickup": 85.0, "game-interactable": 200.0}
# HEURISTIC lightness bands. Light mode must stay dark enough for 3:1 on near-white; dark mode
# light enough for 3:1 on near-black. ~0.08 L spacing keeps worst-case CVD dE above 0.08.
BANDS = {"light": [0.34, 0.44, 0.53, 0.62], "dark": [0.67, 0.76, 0.85, 0.93]}
MIN_SEP_DE = 0.09  # HEURISTIC target for band assignment (check gate defaults to 0.08)


def _worst_de(x: RGB, y: RGB) -> float:
    return min([delta_e_ok(x, y)] + [delta_e_ok(simulate(x, k), simulate(y, k)) for k in ("protan", "deutan", "tritan")])


def assign_bands(spec: Dict[str, Tuple[float, float]], bands: List[float], surfaces: List[str],
                 need: float = 3.0) -> Dict[str, str]:
    """spec: role -> (hue, chroma). Try every role->band permutation, nudge each colour to `need`
    contrast on its worst surface, and keep the assignment with the largest minimum CVD-worst dE."""
    from itertools import permutations
    names = list(spec)
    candidates = []
    for perm in permutations(bands, len(names)):
        cols, kept = {}, 0.0
        for n, L in zip(names, perm):
            H, C = spec[n]
            hx = rgb_to_hex(oklch_to_rgb(L, C, H)[0])
            worst = min(surfaces, key=lambda s: contrast_ratio(hex_to_rgb(hx), hex_to_rgb(s)))
            cols[n] = nudge_until(hx, worst, need)
            kept += min(1.0, rgb_to_oklch(hex_to_rgb(cols[n]))[1] / C) if C > 0 else 1.0
        sep = min((_worst_de(hex_to_rgb(cols[a]), hex_to_rgb(cols[b]))
                   for i, a in enumerate(names) for b in names[i + 1:]), default=1.0)
        candidates.append((sep, kept, cols))
    # Prefer assignments that clear the separation target, then the one that keeps the most
    # chroma (a hazard red parked at L 0.9 turns pink: separable but useless). Else best separation.
    ok = [c for c in candidates if c[0] >= MIN_SEP_DE]
    pick = max(ok, key=lambda c: (c[1], c[0])) if ok else max(candidates, key=lambda c: c[0])
    return pick[2]


def _tok(hex_: str, desc: str = "") -> dict:
    rgb = hex_to_rgb(hex_)
    t = {"$type": "color", "$value": {"colorSpace": "srgb", "components": [round(c, 4) for c in rgb], "hex": hex_.lower()}}
    if desc:
        t["$description"] = desc
    return t


def build_theme(seed: str, accent: Optional[str] = None) -> dict:
    """Light + dark role maps. Every role passes its own check after the auto-fix pass."""
    _, C_seed, H = rgb_to_oklch(hex_to_rgb(seed))
    primary = make_scale(seed)
    neutral = make_scale(rgb_to_hex(oklch_to_rgb(0.6, 0.02, H)[0]))  # tinted neutral, same hue family
    acc = make_scale(accent) if accent else None
    sem_spec = {k: (h, 0.15) for k, h in SEMANTIC_HUES.items()}
    game_spec = {"game-player": (H, min(max(C_seed, 0.08), 0.20)), **{k: (h, 0.17) for k, h in GAME_HUES.items()}}

    def roles(mode: str) -> Dict[str, str]:
        if mode == "light":
            r = {
                "bg": neutral[50]["hex"], "surface": "#ffffff", "surface-2": neutral[100]["hex"],
                "text": neutral[950]["hex"], "text-muted": neutral[700]["hex"],
                "border": neutral[300]["hex"], "focus": primary[600]["hex"],
                "primary": primary[600]["hex"], "primary-hover": primary[700]["hex"],
            }
            if acc:
                r["accent"] = acc[600]["hex"]
        else:
            r = {
                "bg": neutral[950]["hex"], "surface": neutral[900]["hex"], "surface-2": neutral[800]["hex"],
                "text": neutral[50]["hex"], "text-muted": neutral[300]["hex"],
                "border": neutral[700]["hex"], "focus": primary[300]["hex"],
                "primary": primary[400]["hex"], "primary-hover": primary[300]["hex"],
            }
            if acc:
                r["accent"] = acc[400]["hex"]
        surfaces = [r["bg"], r["surface"], r["surface-2"]]
        # semantic + game roles: separated by lightness band AND hue (see references/color-theory.md)
        r.update(assign_bands(sem_spec, BANDS[mode], surfaces))
        r.update(assign_bands(game_spec, BANDS[mode], surfaces))
        # auto-fix pass against the strictest surface each role sits on
        for role, need in [("text", 7.0), ("text-muted", 4.5), ("focus", 3.0), ("primary", 3.0), ("accent", 3.0)]:
            if role not in r:
                continue
            worst = min(surfaces, key=lambda s: contrast_ratio(hex_to_rgb(r[role]), hex_to_rgb(s)))
            r[role] = nudge_until(r[role], worst, need)
        for k in ["primary", "accent", "success", "warning", "danger", "info"]:
            if k in r:
                r[f"on-{k}"] = best_on_color(r[k])
                if contrast_ratio(hex_to_rgb(r[f"on-{k}"]), hex_to_rgb(r[k])) < 4.5:
                    # darken/lighten the fill until its on-color reaches AA text
                    on = hex_to_rgb(r[f"on-{k}"])
                    d = -1 if rel_luminance(on) > 0.5 else 1
                    r[k] = nudge_until(r[k], r[f"on-{k}"], 4.5, direction=d)
        return r

    light, dark = roles("light"), roles("dark")
    hue_gap = abs((H - GAME_HUES["game-hazard"] + 180) % 360 - 180)
    if hue_gap < 30 and C_seed > 0.05:
        print(f"NOTE: brand hue {H:.0f} is within {hue_gap:.0f} deg of the hazard hue; players will read the "
              "player colour as danger. Separate them by more than lightness (shape/outline), or override game-player.",
              file=sys.stderr)
    checks = {
        "pairs": [
            ["text", "bg", "text-aaa"], ["text", "surface", "text-aaa"], ["text", "surface-2", "text"],
            ["text-muted", "bg", "text"], ["text-muted", "surface", "text"],
            ["focus", "bg", "ui"], ["border", "bg", "advisory"],
        ] + [[f"on-{k}", k, "text"] for k in ["primary", "accent", "success", "warning", "danger", "info"]
             if k in light]
          + [[k, "bg", "ui"] for k in ["primary", "success", "warning", "danger", "info",
                                       "game-player", "game-hazard", "game-pickup", "game-interactable"]],
        "distinct": [["game-player", "game-hazard", "game-pickup", "game-interactable"],
                     ["success", "warning", "danger", "info"]],
    }
    return {
        "$description": f"CLAW theme generated by claw_color.py from seed {seed}" + (f", accent {accent}" if accent else ""),
        "color": {
            "light": {k: _tok(v) for k, v in light.items()},
            "dark": {k: _tok(v) for k, v in dark.items()},
            "scale": {"primary": {str(s): _tok(v["hex"]) for s, v in primary.items()},
                      "neutral": {str(s): _tok(v["hex"]) for s, v in neutral.items()}},
        },
        "$extensions": {"com.claw.checks": checks},
    }

# ---------------------------------------------------------------- token IO

def _hex_of(tok) -> str:
    if isinstance(tok, str):
        return tok
    v = tok.get("$value", tok)
    if isinstance(v, str):
        return v
    if v.get("hex"):
        return v["hex"]
    if v.get("colorSpace") == "srgb":
        return rgb_to_hex(tuple(v["components"]))  # type: ignore
    if v.get("colorSpace") == "oklch":
        rgb, _ = oklch_to_rgb(*v["components"])
        return rgb_to_hex(rgb)
    raise ValueError(f"unsupported token value (add a hex fallback): {v}")


def load_modes(path: str) -> Tuple[Dict[str, Dict[str, str]], dict]:
    with open(path) as f:
        data = json.load(f)
    color = data.get("color", data)
    modes = {}
    for mode in ("light", "dark"):
        if mode in color:
            modes[mode] = {k: _hex_of(v) for k, v in color[mode].items() if not k.startswith("$")}
    if not modes:  # flat map {"bg": "#fff", ...}
        modes["default"] = {k: _hex_of(v) for k, v in color.items() if not k.startswith("$")}
    checks = data.get("$extensions", {}).get("com.claw.checks", {})
    return modes, checks

# ---------------------------------------------------------------- commands

def cmd_contrast(a):
    fg, bg = hex_to_rgb(a.fg), hex_to_rgb(a.bg)
    r = contrast_ratio(fg, bg)
    print(f"{a.fg} on {a.bg}: {r:.2f}:1")
    for k in ("text", "large-text", "ui", "text-aaa"):
        print(f"  {k:<11} needs {REQUIRED[k]}:1  {'PASS' if r >= REQUIRED[k] else 'FAIL'}")
    return 0


def cmd_simulate(a):
    print(f"{'input':<9}{'protan':<9}{'deutan':<9}{'tritan':<9}gray")
    for h in a.hex:
        rgb = hex_to_rgb(h)
        print(f"{h:<9}" + "".join(f"{rgb_to_hex(simulate(rgb, k)):<9}" for k in ("protan", "deutan", "tritan", "gray")))
    if len(a.hex) > 1:
        print("\nPairwise OKLab dE (normal / protan / deutan / tritan):")
        for i in range(len(a.hex)):
            for j in range(i + 1, len(a.hex)):
                x, y = hex_to_rgb(a.hex[i]), hex_to_rgb(a.hex[j])
                ds = [delta_e_ok(x, y)] + [delta_e_ok(simulate(x, k), simulate(y, k)) for k in ("protan", "deutan", "tritan")]
                print(f"  {a.hex[i]} vs {a.hex[j]}: " + " / ".join(f"{d:.3f}" for d in ds))
    return 0


def cmd_scale(a):
    sc = make_scale(a.hex, a.chroma_cap)
    if a.json:
        print(json.dumps({a.name: sc}, indent=2))
        return 0
    print(f"/* {a.name} scale from {a.hex} (OKLCH, gamut-mapped to sRGB) */")
    for s, v in sc.items():
        L, C, H = v["oklch"]
        flag = "  /* chroma reduced to fit sRGB */" if v["gamut_clipped"] else ""
        print(f"--{a.name}-{s}: {v['hex']}; /* oklch({L:.3f} {C:.3f} {H:.1f}) white {contrast_ratio((1,1,1), hex_to_rgb(v['hex'])):.2f} black {contrast_ratio((0,0,0), hex_to_rgb(v['hex'])):.2f} */{flag}")
    return 0


def run_checks(modes, checks, min_de: float, strict: bool) -> Tuple[List[str], int]:
    lines, fails = [], 0
    pairs = checks.get("pairs") or []
    distinct = checks.get("distinct") or []
    for mode, roles in modes.items():
        lines.append(f"\n== {mode} ==")
        if not pairs:
            lines.append("  (no pairs declared in $extensions.com.claw.checks; nothing to gate)")
        for fg, bg, kind in pairs:
            if fg not in roles or bg not in roles:
                continue
            r = contrast_ratio(hex_to_rgb(roles[fg]), hex_to_rgb(roles[bg]))
            need = REQUIRED[kind]
            ok = r >= need
            status = "PASS" if ok else ("WARN" if kind == "advisory" and not strict else "FAIL")
            if status == "FAIL":
                fails += 1
            lines.append(f"  {status}  {fg:<18} on {bg:<10} {r:5.2f}:1  (needs {need}:1 {kind})")
        for group in distinct:
            present = [g for g in group if g in roles]
            for i in range(len(present)):
                for j in range(i + 1, len(present)):
                    x, y = hex_to_rgb(roles[present[i]]), hex_to_rgb(roles[present[j]])
                    worst_kind, worst = "normal", delta_e_ok(x, y)
                    for k in ("protan", "deutan", "tritan"):
                        d = delta_e_ok(simulate(x, k), simulate(y, k))
                        if d < worst:
                            worst_kind, worst = k, d
                    dL = abs(rgb_to_oklab(x)[0] - rgb_to_oklab(y)[0])
                    ok = worst >= min_de
                    if not ok:
                        fails += 1
                    note = "" if dL >= 0.10 else "  (lightness gap < 0.10: grayscale/low-vision risk; pair with shape/icon)"
                    lines.append(f"  {'PASS' if ok else 'FAIL'}  distinct {present[i]} vs {present[j]}: worst dE {worst:.3f} ({worst_kind}), dL {dL:.3f}{note}")
        for role, h in roles.items():
            L, C, H = rgb_to_oklch(hex_to_rgb(h))
            if L < 0.02 and role.startswith("bg"):
                lines.append(f"  NOTE  {role} is near pure black; consider L>=0.12 to reduce OLED smear and halation")
    return lines, fails


def cmd_check(a):
    modes, checks = load_modes(a.tokens)
    lines, fails = run_checks(modes, checks, a.min_de, a.strict)
    print("\n".join(lines))
    print(f"\n{'FAILED' if fails else 'OK'}: {fails} failing check(s). dE threshold {a.min_de} is a HEURISTIC (tune with --min-de).")
    return 1 if fails else 0


def to_css(modes: Dict[str, Dict[str, str]], prefix: str = "c") -> str:
    out = ["/* generated by claw_color.py; edit tokens.json, not this file */"]
    if "default" in modes:
        out.append(":root {" + "".join(f"\n  --{prefix}-{k}: {v};" for k, v in modes["default"].items()) + "\n}")
        return "\n".join(out) + "\n"
    light, dark = modes.get("light", {}), modes.get("dark", {})
    out.append(":root, [data-theme=\"light\"] {\n  color-scheme: light;" + "".join(f"\n  --{prefix}-{k}: {v};" for k, v in light.items()) + "\n}")
    if dark:
        body = "".join(f"\n  --{prefix}-{k}: {v};" for k, v in dark.items())
        out.append("[data-theme=\"dark\"] {\n  color-scheme: dark;" + body + "\n}")
        out.append("@media (prefers-color-scheme: dark) {\n  :root:not([data-theme=\"light\"]) {\n    color-scheme: dark;" + body.replace("\n  ", "\n    ") + "\n  }\n}")
    return "\n".join(out) + "\n"


def to_js(modes: Dict[str, Dict[str, str]]) -> str:
    return "// generated by claw_color.py; for canvas/WebGL code that can't read CSS vars\nexport const colors = " + json.dumps(modes, indent=2) + ";\n"


def cmd_css(a):
    modes, _ = load_modes(a.tokens)
    css = to_css(modes, a.prefix)
    if a.out:
        open(a.out, "w").write(css)
        print(f"wrote {a.out}")
    else:
        print(css)
    if a.js:
        open(a.js, "w").write(to_js(modes))
        print(f"wrote {a.js}")
    return 0


def cmd_theme(a):
    theme = build_theme(a.seed, a.accent)
    text = json.dumps(theme, indent=2)
    if a.out:
        open(a.out, "w").write(text + "\n")
        print(f"wrote {a.out}")
    else:
        print(text)
    modes = {m: {k: _hex_of(v) for k, v in theme["color"][m].items()} for m in ("light", "dark")}
    if a.css:
        open(a.css, "w").write(to_css(modes))
        print(f"wrote {a.css}")
    lines, fails = run_checks(modes, theme["$extensions"]["com.claw.checks"], a.min_de, False)
    print("\n".join(lines), file=sys.stderr)
    if fails:
        print(f"\n{fails} check(s) still failing after auto-fix: adjust seed/roles by hand.", file=sys.stderr)
    return 1 if fails else 0


def cmd_simulate_image(a):
    """Render protan/deutan/tritan/gray versions of screenshots (e.g. claw-kit qa/shots/*.png)."""
    try:
        from PIL import Image
    except ImportError:
        print("simulate-image needs Pillow: pip install pillow", file=sys.stderr)
        return 2
    import os
    os.makedirs(a.out_dir, exist_ok=True)
    lut_lin = [srgb_to_linear(i / 255) for i in range(256)]
    enc = [round(linear_to_srgb(i / 4095) * 255) for i in range(4096)]
    for path in a.images:
        im = Image.open(path).convert("RGB")
        stem = os.path.splitext(os.path.basename(path))[0]
        for kind in ("protan", "deutan", "tritan", "gray"):
            if kind == "gray":
                m = ((0.2126, 0.7152, 0.0722),) * 3
            else:
                m = CVD[kind]
            def px(c, m=m):
                r, g, b = lut_lin[c[0]], lut_lin[c[1]], lut_lin[c[2]]
                return tuple(enc[int(max(0.0, min(1.0, m[i][0] * r + m[i][1] * g + m[i][2] * b)) * 4095)] for i in range(3))
            cache = {}
            data = []
            pixels = im.get_flattened_data() if hasattr(im, "get_flattened_data") else im.getdata()
            for c in pixels:
                v = cache.get(c)
                if v is None:
                    v = cache[c] = px(c)
                data.append(v)
            out = Image.new("RGB", im.size)
            out.putdata(data)
            dest = os.path.join(a.out_dir, f"{stem}.{kind}.png")
            out.save(dest)
            print(f"wrote {dest}")
    return 0


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    s = sp.add_parser("contrast"); s.add_argument("fg"); s.add_argument("bg"); s.set_defaults(f=cmd_contrast)
    s = sp.add_parser("simulate"); s.add_argument("hex", nargs="+"); s.set_defaults(f=cmd_simulate)
    s = sp.add_parser("scale"); s.add_argument("hex"); s.add_argument("--name", default="primary")
    s.add_argument("--chroma-cap", type=float, default=None); s.add_argument("--json", action="store_true"); s.set_defaults(f=cmd_scale)
    s = sp.add_parser("theme"); s.add_argument("seed"); s.add_argument("--accent"); s.add_argument("-o", "--out")
    s.add_argument("--css"); s.add_argument("--min-de", type=float, default=0.08); s.set_defaults(f=cmd_theme)
    s = sp.add_parser("check"); s.add_argument("tokens"); s.add_argument("--min-de", type=float, default=0.08)
    s.add_argument("--strict", action="store_true", help="advisory pairs fail instead of warn"); s.set_defaults(f=cmd_check)
    s = sp.add_parser("simulate-image"); s.add_argument("images", nargs="+"); s.add_argument("--out-dir", default="qa/cvd")
    s.set_defaults(f=cmd_simulate_image)
    s = sp.add_parser("css"); s.add_argument("tokens"); s.add_argument("-o", "--out"); s.add_argument("--js")
    s.add_argument("--prefix", default="c"); s.set_defaults(f=cmd_css)
    a = p.parse_args(argv)
    return a.f(a)


if __name__ == "__main__":
    sys.exit(main())
