from __future__ import annotations

import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOTS = (ROOT / "apps" / "backend", ROOT / "apps" / "frontend")
IGNORED_DIRS = {"node_modules", "dist", ".next", "out", "coverage", "rush-logs", ".rush"}

RENAMES = {
    "identity-access/audit/service.js": "identity-access/audit/audit.service.js",
    "audit/service.js": "audit/audit.service.js",
    "identity-access/audit/audit-read.service.js": "identity-access/audit/read.service.js",
    "identity-access/audit/audit-read.controller.js": "identity-access/audit/read.controller.js",
    "identity-access/auth/auth.types.js": "identity-access/auth/types.js",
    "auth/auth.types.js": "auth/types.js",
    "identity-access/auth/service.js": "identity-access/auth/auth.service.js",
    "auth/service.js": "auth/auth.service.js",
    "identity-access/auth/controller.js": "identity-access/auth/auth.controller.js",
    "outbox/service.js": "outbox/outbox.service.js",
    "public-access/public-access-grant.service.js": "public-access/grant.service.js",
    "expense/category/controller.js": "expense/category/category.controller.js",
    "expense/category/dto.js": "expense/category/category.dto.js",
    "expense/category/service.js": "expense/category/category.service.js",
    "expense/controller.js": "expense/expense.controller.js",
    "expense/dto.js": "expense/expense.dto.js",
    "expense/service.js": "expense/expense.service.js",
    "health/controller.js": "health/health.controller.js",
    "system-backup/controller.js": "system-backup/system-backup.controller.js",
    "system-backup/dto.js": "system-backup/system-backup.dto.js",
    "system-backup/service.js": "system-backup/system-backup.service.js",
    "system-backup/system-backup-restore.controller.js": "system-backup/restore.controller.js",
    "system-backup/system-backup-restore.dto.js": "system-backup/restore.dto.js",
    "system-backup/system-backup-restore.service.js": "system-backup/restore.service.js",
    "payment/payment-allocation.service.js": "payment/allocation.service.js",
    "payment-attempt-admin.controller.js": "attempt-admin.controller.js",
    "payment-attempt.controller.js": "attempt.controller.js",
    "payment-attempt.service.js": "attempt.service.js",
    "payment-h3-forfeiture.worker.js": "h3-forfeiture.worker.js",
    "payment-obligation.service.js": "obligation.service.js",
}

LOCAL_RENAMES = {
    "apps/backend/src/modules/expense/category/category.controller.ts": {"./dto.js": "./category.dto.js", "./service.js": "./category.service.js"},
    "apps/backend/src/modules/expense/category/category.service.ts": {"./dto.js": "./category.dto.js"},
    "apps/backend/src/modules/expense/expense.controller.ts": {"./dto.js": "./expense.dto.js", "./service.js": "./expense.service.js"},
    "apps/backend/src/modules/expense/expense.service.ts": {"./dto.js": "./expense.dto.js"},
    "apps/backend/src/modules/expense/expense.module.ts": {"./category/controller.js": "./category/category.controller.js", "./category/service.js": "./category/category.service.js", "./controller.js": "./expense.controller.js", "./service.js": "./expense.service.js"},
    "apps/backend/src/modules/health/health.module.ts": {"./controller.js": "./health.controller.js"},
    "apps/backend/src/modules/identity-access/audit/read.controller.ts": {"./audit-read.service.js": "./read.service.js"},
    "apps/backend/src/modules/identity-access/auth/auth.controller.ts": {"./service.js": "./auth.service.js", "./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/current-user.decorator.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/identity-lifecycle.controller.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/mfa.controller.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/mfa.service.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/auth.service.ts": {"./auth.types.js": "./types.js"},
    "apps/backend/src/modules/identity-access/auth/session-auth.guard.ts": {"./service.js": "./auth.service.js"},
    "apps/backend/src/modules/identity-access/identity-access.module.ts": {"./audit/service.js": "./audit/audit.service.js", "./auth/controller.js": "./auth/auth.controller.js", "./auth/service.js": "./auth/auth.service.js"},
    "apps/backend/src/modules/outbox/outbox.module.ts": {"./service.js": "./outbox.service.js"},
    "apps/backend/src/modules/public-access/public-access.module.ts": {"./public-access-grant.service.js": "./grant.service.js"},
    "apps/backend/src/modules/system-backup/system-backup.controller.ts": {"./dto.js": "./system-backup.dto.js", "./service.js": "./system-backup.service.js"},
    "apps/backend/src/modules/system-backup/restore.controller.ts": {"./dto.js": "./system-backup.dto.js"},
    "apps/backend/src/modules/system-backup/system-backup.module.ts": {"./controller.js": "./system-backup.controller.js", "./service.js": "./system-backup.service.js"},
    "apps/backend/src/modules/payment/attempt.service.ts": {"./payment-allocation.service.js": "./allocation.service.js"},
    "apps/backend/src/modules/payment/h3-forfeiture.worker.ts": {"./payment-allocation.service.js": "./allocation.service.js"},
    "apps/backend/src/modules/payment/payment.module.ts": {"./payment-allocation.service.js": "./allocation.service.js"},
    "apps/frontend/src/app/(dashboard)/dashboard/[section]/page.tsx": {
        "@/modules/dashboard/dashboard-preview-data": "@/modules/dashboard/preview-data",
        "@/modules/dashboard/dashboard-preview-table": "@/modules/dashboard/preview-table",
        "@/modules/audit/audit-log-view": "@/modules/audit/log-view",
        "@/modules/booking/booking-management-view": "@/modules/booking/management-view",
        "@/modules/catalog/catalog-pricing-management-view": "@/modules/catalog/pricing-management-view",
        "@/modules/catalog/catalog-source-management-view": "@/modules/catalog/source-management-view",
        "@/modules/finance/finance-workspace-view": "@/modules/finance/workspace-view",
        "@/modules/system-backup/system-backup-view": "@/modules/system-backup/view",
        "@/modules/whatsapp/whatsapp-settings-view": "@/modules/whatsapp/settings-view",
    },
    "apps/frontend/src/app/(dashboard)/dashboard/manifest/page.tsx": {
        "@/modules/operations/departure-manifest/departure-manifest-workspace": "@/modules/operations/departure-manifest/workspace",
    },
    "apps/frontend/src/app/(dashboard)/dashboard/page.tsx": {
        "@/modules/team/team-provider": "@/modules/team/provider",
        "@/modules/dashboard/dashboard-summary": "@/modules/dashboard/summary",
    },
    "apps/frontend/src/app/(public)/team/[slug]/page.tsx": {
        "@/modules/team/team-provider": "@/modules/team/provider",
    },
    "apps/frontend/src/app/(public)/team/page.tsx": {
        "@/modules/team/team-directory": "@/modules/team/directory",
    },
    "apps/frontend/src/components/public-site-footer.tsx": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
    },
    "apps/frontend/src/components/public-site-header.tsx": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
    },
    "apps/frontend/src/lib/data-provider.ts": {
        "@/modules/team/team-repository": "@/modules/team/repository",
        "@/modules/website-content/website-content-repository": "@/modules/website-content/repository",
    },
    "apps/frontend/src/modules/booking/management-view.tsx": {
        "./booking-cancellation-review-panel": "./cancellation-review-panel",
    },
    "apps/frontend/src/modules/catalog/pricing-management-view.tsx": {
        "@/modules/catalog/catalog-itinerary-management-view": "@/modules/catalog/itinerary-management-view",
    },
    "apps/frontend/src/modules/catalog/trip-management-view.tsx": {
        "./catalog-product-media-manager": "./product-media-manager",
    },
    "apps/frontend/src/modules/dashboard/preview-data.ts": {
        "@/modules/team/team-provider": "@/modules/team/provider",
    },
    "apps/frontend/src/modules/dashboard/preview-table.tsx": {
        "@/modules/dashboard/dashboard-preview-data": "@/modules/dashboard/preview-data",
    },
    "apps/frontend/src/modules/finance/workspace-view.tsx": {
        "./finance-overview-view": "./overview-view",
        "./finance-reports-view": "./reports-view",
    },
    "apps/frontend/src/modules/operations/crew-roster/panel.tsx": {
        "./crew-roster-data": "./profile-options",
    },
    "apps/frontend/src/modules/operations/departure-manifest/workspace.tsx": {
        "./departure-manifest-panel": "./panel",
    },
    "apps/frontend/src/modules/scheduling/departure-management-view.tsx": {
        "@/modules/operations/crew-roster/crew-roster-panel": "@/modules/operations/crew-roster/panel",
        "@/modules/operations/departure-manifest/departure-manifest-panel": "@/modules/operations/departure-manifest/panel",
    },
    "apps/frontend/src/modules/team/api.ts": {
        "@/modules/team/team-model": "@/modules/team/model",
        "@/modules/team/team-repository": "@/modules/team/repository",
    },
    "apps/frontend/src/modules/team/demo-team-profiles.ts": {
        "@/modules/team/team-model": "@/modules/team/model",
    },
    "apps/frontend/src/modules/team/directory-preview.tsx": {
        "@/modules/team/team-model": "@/modules/team/model",
    },
    "apps/frontend/src/modules/team/directory.tsx": {
        "@/modules/team/team-directory-preview": "@/modules/team/directory-preview",
        "@/modules/team/team-provider": "@/modules/team/provider",
    },
    "apps/frontend/src/modules/team/mock-team-repository.ts": {
        "@/modules/team/team-repository": "@/modules/team/repository",
    },
    "apps/frontend/src/modules/team/repository.ts": {
        "@/modules/team/team-model": "@/modules/team/model",
    },
    "apps/frontend/src/modules/website-content/api.ts": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
        "@/modules/website-content/website-content-repository": "@/modules/website-content/repository",
    },
    "apps/frontend/src/modules/website-content/homepage-content-editor.tsx": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
    },
    "apps/frontend/src/modules/website-content/homepage-hero-copy.tsx": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
    },
    "apps/frontend/src/modules/website-content/mock-website-content-repository.ts": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
        "@/modules/website-content/website-content-repository": "@/modules/website-content/repository",
    },
    "apps/frontend/src/modules/website-content/repository.ts": {
        "@/modules/website-content/website-content-model": "@/modules/website-content/model",
    },
    "apps/frontend/testing/unit/modules/dashboard/summary.test.ts": {
        "../../../../src/modules/dashboard/dashboard-summary.ts": "../../../../src/modules/dashboard/summary.ts",
    },
    "apps/frontend/testing/unit/modules/operations/crew-roster/profile-options.test.ts": {
        "../../../../../src/modules/operations/crew-roster/crew-roster-data.ts": "../../../../../src/modules/operations/crew-roster/profile-options.ts",
    },
}

def main() -> None:
    changed_files = 0
    replacements = 0
    for source_root in SOURCE_ROOTS:
        for directory, subdirectories, filenames in os.walk(source_root):
            subdirectories[:] = [name for name in subdirectories if name not in IGNORED_DIRS]
            for filename in filenames:
                path = Path(directory) / filename
                if path.suffix not in {".ts", ".tsx", ".js", ".mjs", ".cjs"}:
                    continue
                original = path.read_text(encoding="utf-8")
                updated = original
                for old, new in RENAMES.items():
                    # Rewrite relative module specifiers while preserving their relative prefix.
                    pattern = re.compile(
                        r"""(?P<open>['"](?:\.\.?/)+(?:[^'"]*/)*?)"""
                        + re.escape(old)
                        + r"""(?P<close>['"])"""
                    )
                    updated, count = pattern.subn(
                        lambda match: match.group("open") + new + match.group("close"),
                        updated,
                    )
                    replacements += count
                relative_path = path.relative_to(ROOT).as_posix()
                for old, new in LOCAL_RENAMES.get(relative_path, {}).items():
                    pattern = re.compile(r"""(?P<open>['"])""" + re.escape(old) + r"""(?P<close>['"])""")
                    updated, count = pattern.subn(
                        lambda match: match.group("open") + new + match.group("close"),
                        updated,
                    )
                    replacements += count
                if updated != original:
                    path.write_text(updated, encoding="utf-8", newline="")
                    changed_files += 1
    print(f"File berubah: {changed_files}")
    print(f"Import diperbarui: {replacements}")
    print("Tidak ada perubahan jika script dijalankan ulang setelah semua referensi diperbaiki.")


if __name__ == "__main__":
    main()
