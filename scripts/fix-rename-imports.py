from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "apps" / "backend"

RENAMES = {
    "identity-access/audit/audit.service.js": "identity-access/audit/service.js",
    "identity-access/audit/audit-read.service.js": "identity-access/audit/read.service.js",
    "identity-access/audit/audit-read.controller.js": "identity-access/audit/read.controller.js",
    "identity-access/auth/auth.types.js": "identity-access/auth/types.js",
    "identity-access/auth/auth.service.js": "identity-access/auth/service.js",
    "identity-access/auth/auth.controller.js": "identity-access/auth/controller.js",
    "outbox/outbox.service.js": "outbox/service.js",
    "public-access/public-access-grant.service.js": "public-access/grant.service.js",
    "expense/category/category.controller.js": "expense/category/controller.js",
    "expense/category/category.dto.js": "expense/category/dto.js",
    "expense/category/category.service.js": "expense/category/service.js",
    "expense/expense.controller.js": "expense/controller.js",
    "expense/expense.dto.js": "expense/dto.js",
    "expense/expense.service.js": "expense/service.js",
    "health/health.controller.js": "health/controller.js",
    "system-backup/system-backup.controller.js": "system-backup/controller.js",
    "system-backup/system-backup.dto.js": "system-backup/dto.js",
    "system-backup/system-backup.service.js": "system-backup/service.js",
    "system-backup/system-backup-restore.controller.js": "system-backup/restore.controller.js",
    "system-backup/system-backup-restore.dto.js": "system-backup/restore.dto.js",
    "system-backup/system-backup-restore.service.js": "system-backup/restore.service.js",
}

def main() -> None:
    changed_files = 0
    replacements = 0
    for path in BACKEND.rglob("*"):
        if not path.is_file() or path.suffix not in {".ts", ".tsx", ".js", ".mjs", ".cjs"}:
            continue
        original = path.read_text(encoding="utf-8")
        updated = original
        for old, new in RENAMES.items():
            # Only rewrite relative module specifiers, preserving their relative prefix.
            pattern = re.compile(r"(?P<open>['\"](?:\\.{1,2}/)+)" + re.escape(old) + r"(?P<close>['\"])")
            updated, count = pattern.subn(lambda m: m.group("open") + new + m.group("close"), updated)
            replacements += count
        if updated != original:
            path.write_text(updated, encoding="utf-8", newline="")
            changed_files += 1
    print(f"File berubah: {changed_files}")
    print(f"Import diperbarui: {replacements}")
    print("Tidak ada perubahan jika script dijalankan ulang setelah semua referensi diperbaiki.")

if __name__ == "__main__":
    main()
