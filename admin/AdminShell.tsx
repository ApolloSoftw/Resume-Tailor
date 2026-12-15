"use client";

import { PORTALS } from "@/lib/portals";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const TABS = [
  { href: "/admin/dashboard", label: "Dashboard" },
  { href: "/admin/profiles", label: "Profiles" },
  { href: "/admin/tech-skills", label: "Tech skills" },
  { href: "/admin/resume-styles", label: "Resume styles" },
  { href: "/admin/accounts", label: "Accounts" },
  { href: "/admin/google-drive", label: "Google Drive" },
  { href: "/admin/api-keys", label: "API keys" },
];

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "A";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AdminShell({
  userName,
  children,
}: {
  userName: string;
  children: ReactNode;
}) {
  const pathname = usePathname();

  async function onSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = PORTALS.admin.loginPath;
  }

  return (
    <div className="sans min-h-screen bg-neutral-50 text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-block h-4 w-4 rotate-45 bg-neutral-800" />
            <span className="text-sm font-semibold tracking-tight">Resume Tailor</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              className="text-sm text-neutral-500 hover:text-neutral-900"
              type="button"
              onClick={onSignOut}
            >
              Sign out
            </button>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold">
              {initials(userName)}
            </span>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-6 px-6">
          {TABS.map((tab) => {
            const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`border-b-2 py-3 text-sm ${
                  active
                    ? "border-neutral-900 font-semibold text-neutral-900"
                    : "border-transparent text-neutral-500 hover:text-neutral-900"
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  );
}
