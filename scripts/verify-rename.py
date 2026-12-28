#!/usr/bin/env python3
"""Guard source-level invariants while renaming NUN modules.

Usage:
  python scripts/verify-rename.py snapshot
  python scripts/verify-rename.py check

The snapshot is local-only and intentionally ignored by Git. This is a
heuristic guard, not a substitute for TypeScript, ESLint, or the test suite.
"""
from __future__ import annotations

import argparse
import collections
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / ".rename-snapshot.json"
SOURCE_ROOTS = (
    Path("apps/backend/src"),
    Path("apps/backend/testing"),
    Path("apps/frontend/src"),
    Path("apps/frontend/testing"),
)
SOURCE_SUFFIXES = {".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"}
TEST_RE = re.compile(r"\.(?:spec|test)\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$")
IMPORT_RE = re.compile(
    r"""(?:\b(?:import|export)\s+(?:[^;'"]*?\s+from\s+)?|\bimport\s*\(|\brequire\s*\()\s*['"]([^'"]+)['"]""",
    re.MULTILINE,
)
TEST_TITLE_RE = re.compile(r"""\b(?:describe|it|test|context)\s*\(\s*(['"])(.*?)\1""", re.DOTALL)
CLASS_RE = re.compile(r"\bclass\s+([A-Za-z_$][\w$]*)")
ROUTE_RE = re.compile(r"""@(?:Get|Post|Put|Patch|Delete|Options|Head)\s*\(\s*['"\x60]([^'"\x60]+)['"\x60]""")
PERMISSION_RE = re.compile(r"\bPermission\.([A-Z][A-Z0-9_]*)")
EXTENSIONS = ("", ".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs",
              ".json", "/index.ts", "/index.tsx", "/index.js", "/index.jsx")
IGNORED_PARTS = {"node_modules", "dist", "coverage", ".next", "out", ".turbo",
                 ".rush", "rush-logs", "generated"}


def git_value(*args: str) -> str:
    try:
        return subprocess.check_output(["git", *args], cwd=ROOT, text=True,
                                       stderr=subprocess.DEVNULL).strip()
    except (subprocess.CalledProcessError, FileNotFoundError):
        return "unavailable"


def included(path: Path) -> bool:
    if any(part in IGNORED_PARTS for part in path.parts):
        return False
    if path.name == SNAPSHOT.name:
        return False
    return path.suffix.lower() in SOURCE_SUFFIXES


def source_files() -> list[Path]:
    found: list[Path] = []
    for root in SOURCE_ROOTS:
        absolute = ROOT / root
        if absolute.exists():
            found.extend(p.relative_to(ROOT) for p in absolute.rglob("*")
                         if p.is_file() and included(p.relative_to(ROOT)))
    return sorted(found, key=lambda p: p.as_posix().casefold())


def strip_jsonc(text: str) -> str:
    """Remove JSONC comments and trailing commas without damaging strings."""
    out: list[str] = []
    i = 0
    in_string = False
    escaped = False
    while i < len(text):
        ch = text[i]
        nxt = text[i + 1] if i + 1 < len(text) else ""
        if in_string:
            out.append(ch)
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            i += 1
        elif ch == '"':
            in_string = True
            out.append(ch)
            i += 1
        elif ch == "/" and nxt == "/":
            i += 2
            while i < len(text) and text[i] not in "\r\n":
                i += 1
        elif ch == "/" and nxt == "*":
            i += 2
            while i + 1 < len(text) and text[i:i + 2] != "*/":
                i += 1
            i = min(len(text), i + 2)
        else:
            out.append(ch)
            i += 1
    return re.sub(r",\s*([}\]])", r"\1", "".join(out))


def tsconfig_paths() -> list[tuple[str, str, Path]]:
    mappings: list[tuple[str, str, Path]] = []
    for config in (ROOT / "apps/backend/tsconfig.json",
                   ROOT / "apps/frontend/tsconfig.json",
                   ROOT / "tsconfig.base.json"):
        if not config.exists():
            continue
        try:
            data = json.loads(strip_jsonc(config.read_text(encoding="utf-8")))
        except (ValueError, OSError):
            print(f"WARNING: tidak dapat membaca alias dari {config.relative_to(ROOT)}")
            continue
        options = data.get("compilerOptions", {})
        for pattern, targets in options.get("paths", {}).items():
            for target in targets:
                mappings.append((pattern, target, config.parent))
    return mappings


def resolve_candidate(base: Path, stem: str) -> Path | None:
    candidate = (base / stem).resolve()
    try:
        candidate.relative_to(ROOT.resolve())
    except ValueError:
        return None
    # NodeNext projects commonly write .js import specifiers for .ts source.
    substitutions = {
        ".js": (".ts", ".tsx", ".js", ".jsx"),
        ".jsx": (".tsx", ".jsx"),
        ".mjs": (".mts", ".mjs"),
        ".cjs": (".cts", ".cjs"),
        ".ts": (".ts",),
        ".tsx": (".tsx",),
        ".mts": (".mts",),
        ".cts": (".cts",),
    }
    suffix = candidate.suffix.lower()
    if suffix in substitutions:
        candidates = [candidate.with_suffix(ext) for ext in substitutions[suffix]]
    else:
        candidates = [candidate] + [
            Path(str(candidate) + ext)
            for ext in EXTENSIONS
        ]
        candidates += [candidate / ("index" + ext) for ext in
                       (".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs")]
    for target in candidates:
        if target.is_file():
            return target
    return None


def resolve_import(source: Path, specifier: str,
                   aliases: list[tuple[str, str, Path]]) -> Path | None:
    if specifier.startswith("."):
        return resolve_candidate((ROOT / source).parent, specifier)
    for pattern, target, base in aliases:
        if "*" in pattern:
            prefix, suffix = pattern.split("*", 1)
            if specifier.startswith(prefix) and specifier.endswith(suffix):
                end = len(specifier) - len(suffix) if suffix else len(specifier)
                expanded = target.replace("*", specifier[len(prefix):end])
                result = resolve_candidate(base, expanded)
                if result:
                    return result
        elif specifier == pattern:
            result = resolve_candidate(base, target)
            if result:
                return result
    return None


def collect() -> dict:
    files = source_files()
    aliases = tsconfig_paths()
    unresolved: list[str] = []
    titles: collections.Counter[str] = collections.Counter()
    classes: collections.Counter[str] = collections.Counter()
    routes: collections.Counter[str] = collections.Counter()
    permissions: collections.Counter[str] = collections.Counter()
    resolved_count = 0

    for relative in files:
        source = ROOT / relative
        text = source.read_text(encoding="utf-8", errors="replace")
        if TEST_RE.search(relative.name):
            titles.update(match[1] for match in TEST_TITLE_RE.findall(text))
        classes.update(CLASS_RE.findall(text))
        routes.update(ROUTE_RE.findall(text))
        permissions.update(PERMISSION_RE.findall(text))
        for specifier in IMPORT_RE.findall(text):
            is_alias = any(
                specifier == pattern or (
                    "*" in pattern and specifier.startswith(pattern.split("*", 1)[0])
                )
                for pattern, _, _ in aliases
            )
            if specifier.startswith(".") or specifier.startswith("@/") or is_alias:
                if resolve_import(relative, specifier, aliases) is None:
                    unresolved.append(f"{relative.as_posix()} -> {specifier}")
                else:
                    resolved_count += 1

    return {
        "schema_version": 2,
        "git_head": git_value("rev-parse", "HEAD"),
        "branch": git_value("branch", "--show-current"),
        "files": [p.as_posix() for p in files],
        "test_titles": dict(sorted(titles.items())),
        "class_names": dict(sorted(classes.items())),
        "route_paths": dict(sorted(routes.items())),
        "permission_constants": dict(sorted(permissions.items())),
        "resolved_import_count": resolved_count,
        "unresolved_local_imports": sorted(unresolved),
    }


def compare(baseline: dict, current: dict) -> list[str]:
    messages: list[str] = []
    for key, label in (
        ("test_titles", "judul test"),
        ("class_names", "nama class"),
        ("route_paths", "route decorator"),
        ("permission_constants", "permission constant"),
    ):
        old = collections.Counter(baseline.get(key, {}))
        new = collections.Counter(current.get(key, {}))
        removed, added = old - new, new - old
        if removed:
            messages.append(f"{label} hilang/berkurang: {dict(removed)}")
        if added:
            messages.append(f"{label} baru/bertambah: {dict(added)}")
    old_unresolved = set(baseline.get("unresolved_local_imports", []))
    introduced = sorted(set(current.get("unresolved_local_imports", [])) - old_unresolved)
    if introduced:
        messages.append("import lokal tidak terselesaikan: " + "; ".join(introduced[:30]))
    return messages


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("snapshot", "check"))
    parser.add_argument("--replace", action="store_true",
                        help="replace an existing local snapshot after fixing the checker")
    args = parser.parse_args()
    current = collect()

    if args.command == "snapshot":
        if SNAPSHOT.exists() and not args.replace:
            print(f"ERROR: {SNAPSHOT.name} sudah ada. Gunakan --replace untuk memperbarui baseline.")
            return 2
        SNAPSHOT.write_text(json.dumps(current, indent=2, ensure_ascii=False) + "\n",
                            encoding="utf-8")
        print(f"Snapshot tersimpan: {SNAPSHOT.name} (lokal, jangan commit)")
        print(f"Branch: {current['branch']} | HEAD: {current['git_head']}")
        test_files = [p for p in current["files"] if TEST_RE.search(p)]
        print(f"File source + test: {len(current['files'])}")
        print(f"File test: {len(test_files)}")
        print(f"Judul test terdeteksi: {sum(current['test_titles'].values())}")
        print(f"Import lokal unresolved: {len(current['unresolved_local_imports'])}")
        print(f"Import lokal resolved: {current['resolved_import_count']}")
        return 0

    if not SNAPSHOT.exists():
        print(f"ERROR: {SNAPSHOT.name} tidak ditemukan. Jalankan snapshot terlebih dahulu.")
        return 2
    baseline = json.loads(SNAPSHOT.read_text(encoding="utf-8"))
    if baseline.get("schema_version") != 2:
        print("ERROR: versi snapshot lama/tidak didukung. Jalankan snapshot --replace.")
        return 2

    errors = compare(baseline, current)
    old_files, new_files = set(baseline["files"]), set(current["files"])
    print(f"Baseline HEAD: {baseline.get('git_head')}")
    print(f"Current HEAD:  {current['git_head']}")
    print(f"Path hilang/berubah: {len(old_files - new_files)} | path baru: {len(new_files - old_files)}")
    print(f"File test baseline/current: {sum(1 for p in baseline['files'] if TEST_RE.search(p))}/{sum(1 for p in current['files'] if TEST_RE.search(p))}")
    print(f"Judul test baseline/current: {sum(baseline['test_titles'].values())}/{sum(current['test_titles'].values())}")
    print(f"Import lokal unresolved baseline/current: {len(baseline['unresolved_local_imports'])}/{len(current['unresolved_local_imports'])}")
    if errors:
        print("\nPerlu ditinjau:")
        for error in errors:
            print(f"- {error}")
        return 1
    print("OK: invariant heuristik tidak menunjukkan regresi.")
    print("Tetap jalankan typecheck, lint, test, dan CI; ini bukan bukti kesetaraan perilaku.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
