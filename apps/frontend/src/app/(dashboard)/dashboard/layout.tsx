'use client';

import { useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Bell,
  CalendarDays,
  CircleHelp,
  Compass,
  CreditCard,
  FileText,
  HardDrive,
  Image,
  LayoutDashboard,
  LogOut,
  MapPinned,
  Menu,
  MessageCircle,
  Plane,
  Settings2,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { Button, buttonStyles } from '@/components/ui/button';
import { NunAdventureLogo } from '@/components/nun-adventure-logo';
import { SkipLink } from '@/components/skip-link';
import { AuthGate, useAuthSession } from '@/modules/identity/auth-gate';
import { logout } from '@/modules/identity/auth';

type NavigationItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: string;
  allPermissions?: string[];
  anyPermissions?: string[];
  ownerOnly?: boolean;
};

type NavigationGroup = NavigationItem & { children?: NavigationItem[] };

const navigationGroups: NavigationGroup[] = [
  { label: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  {
    label: 'Trips',
    href: '/dashboard/trips',
    icon: Plane,
    permission: 'catalog.product.read',
    children: [
      {
        label: 'Paket & Pricing',
        href: '/dashboard/packages',
        icon: Compass,
        permission: 'catalog.product.read',
      },
      {
        label: 'Destinasi & kategori',
        href: '/dashboard/destinations',
        icon: MapPinned,
        permission: 'catalog.destination.read',
      },
      {
        label: 'Trip Availability',
        href: '/dashboard/trip-availability',
        icon: CalendarDays,
        permission: 'catalog.product.read',
      },
    ],
  },
  {
    label: 'Departures',
    href: '/dashboard/schedules',
    icon: CalendarDays,
    permission: 'scheduling.departure.read',
  },
  {
    label: 'Bookings',
    href: '/dashboard/bookings',
    icon: FileText,
    permission: 'booking.read',
    children: [
      {
        label: 'Pembayaran',
        href: '/dashboard/payments',
        icon: CreditCard,
        permission: 'payment.attempt.reconcile',
      },
      {
        label: 'Pengingat Pelunasan',
        href: '/dashboard/payment-reminders',
        icon: MessageCircle,
        permission: 'participant.pii.read',
      },
      {
        label: 'Refund',
        href: '/dashboard/refunds',
        icon: Wallet,
        permission: 'payment.refund.read',
      },
      {
        label: 'Keuangan',
        href: '/dashboard/finance',
        icon: Wallet,
        anyPermissions: ['finance.read', 'finance.expense.read'],
      },
    ],
  },
  {
    label: 'Participants',
    href: '/dashboard/participants',
    icon: Users,
    permission: 'participant.read',
  },
  {
    label: 'Permits',
    href: '/dashboard/permits',
    icon: FileText,
    allPermissions: ['participant.permit.read', 'scheduling.departure.read'],
  },
  {
    label: 'Manifest',
    href: '/dashboard/manifest',
    icon: FileText,
    allPermissions: [
      'operations.manifest.read',
      'participant.pii.read',
      'scheduling.departure.read',
    ],
  },
  { label: 'Media Library', href: '/dashboard/media', icon: Image, permission: 'cms.media.read' },
  {
    label: 'Pages & Content',
    href: '/dashboard/content',
    icon: FileText,
    permission: 'cms.page.read',
    children: [
      { label: 'CMS Website', href: '/dashboard/cms', icon: FileText, permission: 'cms.page.read' },
      {
        label: 'Direktori Tim',
        href: '/dashboard/team',
        icon: Users,
        permission: 'cms.team_member.read',
      },
      { label: 'Galeri', href: '/dashboard/gallery', icon: Image, permission: 'cms.gallery.read' },
      {
        label: 'Navigasi website',
        href: '/dashboard/navigation',
        icon: FileText,
        permission: 'cms.navigation.read',
      },
    ],
  },
  {
    label: 'Settings',
    href: '/dashboard/settings',
    icon: Settings2,
    ownerOnly: true,
    children: [
      { label: 'Audit Log', href: '/dashboard/audit', icon: FileText, permission: 'audit.read' },
      {
        label: 'Backup & Pemulihan',
        href: '/dashboard/system-backup',
        icon: HardDrive,
        permission: 'system.backup.read',
      },
      {
        label: 'Hak akses Admin',
        href: '/dashboard/access',
        icon: Users,
        permission: 'identity.permission.manage',
      },
      { label: 'Bantuan', href: '/dashboard/help', icon: CircleHelp },
    ],
  },
];

function isCurrentPath(pathname: string, href: string): boolean {
  if (href === '/dashboard') return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function navigationClass(active: boolean, nested = false): string {
  return `flex min-h-9 items-center gap-3 rounded-control px-3 py-2 text-sm transition-colors duration-fast ease-travel ${
    active
      ? 'bg-brand-50 font-medium text-brand-700'
      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
  } ${nested ? 'text-[13px]' : 'font-medium'}`;
}

function DashboardShell({ children }: Readonly<{ children: ReactNode }>) {
  const session = useAuthSession();
  const apiMode = process.env.NEXT_PUBLIC_DATA_MODE === 'api';
  if (process.env.NODE_ENV === 'production' && !apiMode) {
    throw new Error('Production Admin workspace requires NEXT_PUBLIC_DATA_MODE=api.');
  }
  const ownerBypass = session.isOwner && session.mfaEnabled;
  const canSee = (item: NavigationItem) =>
    (!item.ownerOnly || ownerBypass) &&
    (!item.permission || ownerBypass || session.permissions.includes(item.permission)) &&
    (!item.allPermissions ||
      ownerBypass ||
      item.allPermissions.every((permission) => session.permissions.includes(permission))) &&
    (!item.anyPermissions ||
      ownerBypass ||
      item.anyPermissions.some((permission) => session.permissions.includes(permission)));
  const visibleGroups = navigationGroups
    .map((group) => ({
      ...group,
      visibleChildren: (group.children ?? []).filter(canSee),
    }))
    .filter((group) => canSee(group) || group.visibleChildren.length > 0);

  const router = useRouter();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    function handleEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuToggleRef.current?.focus();
    }
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [menuOpen]);

  const renderGroup = (group: (typeof visibleGroups)[number], mobile = false) => {
    const groupLinkAllowed = canSee(group);
    const active =
      isCurrentPath(pathname, group.href) ||
      group.visibleChildren.some((item) => isCurrentPath(pathname, item.href));
    const GroupIcon = group.icon;
    return (
      <section key={group.href} className={mobile ? 'space-y-1' : 'space-y-1'}>
        {groupLinkAllowed ? (
          <Link
            href={group.href}
            aria-current={isCurrentPath(pathname, group.href) ? 'page' : undefined}
            onClick={mobile ? () => setMenuOpen(false) : undefined}
            className={navigationClass(active)}
          >
            <GroupIcon size={17} strokeWidth={1.7} aria-hidden="true" />
            {group.label}
          </Link>
        ) : (
          <p className="flex min-h-9 items-center gap-3 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <GroupIcon size={16} strokeWidth={1.7} aria-hidden="true" />
            {group.label}
          </p>
        )}
        {group.visibleChildren.length ? (
          <div className="ml-4 space-y-1 border-l border-slate-200 pl-2">
            {group.visibleChildren.map(({ label, href, icon: Icon }) => {
              const childActive = isCurrentPath(pathname, href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={childActive ? 'page' : undefined}
                  onClick={mobile ? () => setMenuOpen(false) : undefined}
                  tabIndex={mobile && !menuOpen ? -1 : undefined}
                  className={navigationClass(childActive, true)}
                >
                  <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                  {label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <SkipLink />
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:flex lg:flex-col">
        <div className="flex h-[72px] items-center border-b border-white/10 bg-black px-4">
          <NunAdventureLogo />
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-6">
          <p className="px-3 pb-3 text-xs font-medium text-slate-500">Ruang kerja</p>
          <nav className="space-y-4" aria-label="Navigasi workspace">
            {visibleGroups.map((group) => renderGroup(group))}
          </nav>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur-sm sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              className={buttonStyles({
                variant: 'secondary',
                size: 'icon',
                className: 'lg:hidden',
              })}
              ref={menuToggleRef}
              aria-label={menuOpen ? 'Tutup navigasi workspace' : 'Buka navigasi workspace'}
              aria-expanded={menuOpen}
              aria-controls="dashboard-mobile-navigation"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? (
                <X size={18} aria-hidden="true" />
              ) : (
                <Menu size={18} aria-hidden="true" />
              )}
            </button>
            <div className="hidden min-w-0 lg:block">
              <p className="truncate text-sm font-semibold">Admin NUN ADVENTURE</p>
              <p className="hidden text-xs text-slate-500 sm:block">Sesi admin terverifikasi</p>
            </div>
            <div className="lg:hidden">
              <NunAdventureLogo />
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Button
              variant="secondary"
              size="icon"
              aria-label="Notifikasi belum tersedia"
              title="Notifikasi belum terhubung"
              disabled
            >
              <Bell size={17} aria-hidden="true" />
            </Button>
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <div className="flex size-9 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-900">
                UI
              </div>
              <div className="hidden sm:block">
                <p className="text-xs font-semibold">Admin NUN</p>
                <p className="text-[11px] text-slate-500">Sesi terverifikasi</p>
              </div>
              <Link
                href="/dashboard/account"
                className="px-2 py-2 text-xs font-semibold text-brand-900 underline-offset-4 hover:underline"
              >
                Akun saya
              </Link>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Keluar dari dashboard"
                title="Keluar"
                onClick={async () => {
                  setLogoutError(false);
                  try {
                    await logout();
                    router.replace('/admin');
                  } catch {
                    setLogoutError(true);
                  }
                }}
              >
                <LogOut size={17} aria-hidden="true" />
              </Button>
            </div>
          </div>
          <nav
            id="dashboard-mobile-navigation"
            aria-label="Navigasi workspace mobile"
            aria-hidden={!menuOpen}
            className={`absolute inset-x-0 top-full max-h-[calc(100vh-4.5rem)] overflow-y-auto border-b border-slate-200 bg-white px-4 py-3 shadow-floating transition-[transform,opacity,visibility] duration-menu ease-travel sm:px-8 lg:hidden ${
              menuOpen
                ? 'visible translate-y-0 opacity-100'
                : 'invisible pointer-events-none -translate-y-1 opacity-0'
            }`}
          >
            <div className="space-y-4">
              {visibleGroups.map((group) => renderGroup(group, true))}
            </div>
          </nav>
        </header>
        <main id="main-content" className="mx-auto w-full max-w-[1440px] p-4 sm:p-8">
          {logoutError ? (
            <p
              role="alert"
              className="mb-6 border-l-2 border-red-600 bg-red-50 px-4 py-3 text-xs leading-5 text-red-900"
            >
              Sesi belum berhasil diakhiri. Periksa koneksi lalu coba kembali.
            </p>
          ) : null}
          <p className="mb-6 border-l-2 border-accent bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-950">
            Beberapa area masih menampilkan data sample sampai integrasi domain terkait selesai.
          </p>
          {children}
        </main>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <AuthGate>
      <DashboardShell>{children}</DashboardShell>
    </AuthGate>
  );
}
