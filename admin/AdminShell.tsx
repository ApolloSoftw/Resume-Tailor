"use client";

import { PORTALS } from "@/lib/portals";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

const TABS = [
  { href: "/admin/dashboard", label: "Dashboard" },
  { href: "/admin/analyze", label: "Analyze" },
  { href: "/admin/profiles", label: "Profiles" },
  { href: "/admin/job-urls", label: "Job URLs" },
  { href: "/admin/banned-companies", label: "Banned companies" },
  { href: "/admin/tech-skills", label: "Tech stack" },
  { href: "/admin/resume-styles", label: "Resume & Cover letter" },
  { href: "/admin/team", label: "Team members" },
  { href: "/admin/accounts", label: "Permission" },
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
  const [menuOpen, setMenuOpen] = useState(false);

  async function onSignOut() {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "ADMIN" }),
    });
    window.location.href = PORTALS.admin.loginPath;
  }

  return (
    <div className="sans flex min-h-screen flex-col bg-[#f6f1e8] text-[#1c2740]">
      <header className="flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center text-[#e87722]">
            <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
              <path fill="currentColor" d="M16 2.5 29.5 28h-6.2L16 12.2 8.7 28H2.5L16 2.5Z" />
              <path fill="#f6f1e8" d="m16 14 4.2 9.2h-8.4L16 14Z" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight">Apollo Resume Tailor</span>
        </div>
        <div className="relative">
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#f0b27a] bg-[#f8dcc4] text-sm font-bold text-[#d35400]"
            aria-expanded={menuOpen}
            aria-label={`Account menu for ${userName}`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {initials(userName)}
          </button>
          {menuOpen ? (
            <button
              type="button"
              className="absolute right-0 mt-2 whitespace-nowrap rounded-lg border border-[#e4ddd2] bg-white px-3 py-2 text-sm font-semibold shadow-sm"
              onClick={onSignOut}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="w-full shrink-0 border-b border-[#e6dfd4] md:w-52 md:border-r md:border-b-0">
          <nav className="flex flex-col py-3">
            {TABS.map((tab) => {
              const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`border-l-2 px-4 py-2.5 text-sm ${
                    active
                      ? "border-[#e87722] bg-white font-semibold text-[#1c2740]"
                      : "border-transparent text-[#6d7b8a] hover:bg-white hover:text-[#1c2740]"
                  }`}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </aside>
        <main className="min-w-0 flex-1 px-6 py-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
