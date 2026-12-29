from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "apps" / "backend"

RENAMES = {
    "identity-access/audit/audit.service.js": "identity-access/audit/service.js",
    "audit/audit.service.js": "audit/service.js",
    "identity-access/audit/audit-read.service.js": "identity-access/audit/read.service.js",
    "identity-access/audit/audit-read.controller.js": "identity-access/audit/read.controller.js",
    "identity-access/auth/auth.types.js": "identity-access/auth/types.js",
    "auth/auth.types.js": "auth/types.js",
    "identity-access/auth/auth.service.js": "identity-access/auth/service.js",
    "auth/auth.service.js": "auth/service.js",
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

LOCAL_RENAMES = {
    "apps/backend/src/modules/expense/category/controller.ts": {"./category.dto.js": "./dto.js", "./category.service.js": "./service.js"},
    "apps/backend/src/modules/expense/category/service.ts": {"./category.dto.js": "./dto.js"},
    "apps/backend/src/modules/expense/controller.ts": {"./expense.dto.js": "./dto.js", "./expense.service.js": "./service.js"},
    "apps/backend/src/modules/expense/service.ts": {"./expense.dto.js": "./dto.js"},
    "apps/backend/src/modules/expense/expense.module.ts": {"./category/category.controller.js": "./category/controller.js", "./category/category.service.js": "./category/service.js", "./expense.controller.js": "./controller.js", "./expense.service.js": "./service.js"},
    "apps/backend/src/modules/health/health.module.ts": {"./health.controller.js": "./controller.js"},
    "apps/backend/src/modules/identity-access/audit/read.controller.ts": {"./audit-read.service.js": "./read.service.js"},
    "apps/backend/src/modules/identity-access/auth/controller.ts": {"./auth.service.js": "./service.js", "./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/current-user.decorator.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/identity-lifecycle.controller.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/mfa.controller.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/mfa.service.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/service.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/session-auth.guard.ts": {"./auth.service.js": "./service.js"},
    "apps/backend/src/modules/identity-access/identity-access.module.ts": {"./audit/audit-read.controller.js": "./audit/read.controller.js", "./audit/audit-read.service.js": "./audit/read.service.js", "./audit/audit.service.js": "./audit/service.js", "./auth/auth.controller.js": "./auth/controller.js", "./auth/auth.service.js": "./auth/service.js"},
    "apps/backend/src/modules/outbox/outbox.module.ts": {"./outbox.service.js": "./service.js"},
    "apps/backend/src/modules/public-access/public-access.module.ts": {"./public-access-grant.service.js": "./grant.service.js"},
    "apps/backend/src/modules/system-backup/controller.ts": {"./system-backup.dto.js": "./dto.js", "./system-backup.service.js": "./service.js"},
    "apps/backend/src/modules/system-backup/restore.controller.ts": {"./system-backup-restore.dto.js": "./restore.dto.js", "./system-backup-restore.service.js": "./restore.service.js", "./system-backup.dto.js": "./dto.js"},
    "apps/backend/src/modules/system-backup/system-backup.module.ts": {"./system-backup-restore.controller.js": "./restore.controller.js", "./system-backup-restore.service.js": "./restore.service.js", "./system-backup.controller.js": "./controller.js", "./system-backup.service.js": "./service.js"},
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
            pattern = re.compile(r"(?P<open>['\"](?:\.\.?/)+(?:[^'\"]*/)*?)" + re.escape(old) + r"(?P<close>['\"])")
            updated, count = pattern.subn(lambda m: m.group("open") + new + m.group("close"), updated)
            replacements += count
        relative_path = path.relative_to(ROOT).as_posix()
        for old, new in LOCAL_RENAMES.get(relative_path, {}).items():
            pattern = re.compile(r"(?P<open>['\"])" + re.escape(old) + r"(?P<close>['\"])")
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
