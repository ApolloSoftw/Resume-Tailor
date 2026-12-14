"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { PORTALS } from "@/lib/portals";

type Portal = (typeof PORTALS)[keyof typeof PORTALS];

export function LoginScreen({ portal }: { portal: Portal }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          role: portal.role,
        }),
      });

      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error || "Unable to sign in.");
        return;
      }

      router.push(portal.homePath);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#0b1c2c] text-[#f4efe6]">
      <div className="mx-auto grid min-h-screen max-w-6xl lg:grid-cols-[1.1fr_0.9fr]">
        <section className="hidden flex-col justify-between p-12 lg:flex">
          <p className="sans text-xs tracking-[0.28em] uppercase text-[#c9a227]">
            Apollo Resume
          </p>
          <div>
            <h1 className="max-w-md text-5xl leading-tight">{portal.title}</h1>
            <p className="mt-5 max-w-md text-lg leading-8 text-[#d7cfc2]">
              {portal.subtitle}
            </p>
          </div>
          <p className="sans text-sm text-[#8ea0b3]">apolloresume.com{portal.path}</p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10">
          <div
            className="w-full max-w-md rounded-2xl bg-[#f4efe6] p-8 text-[#102033] shadow-2xl"
            style={{ boxShadow: `0 24px 80px ${portal.accentSoft}` }}
          >
            <p className="sans mb-2 text-xs tracking-[0.22em] uppercase lg:hidden">
              Apollo Resume
            </p>
            <h2 className="text-3xl">Sign in</h2>
            <p className="sans mt-2 text-sm text-[#4d6275]">
              Use your {portal.title.toLowerCase()} credentials.
            </p>

            <form className="sans mt-8 space-y-5" onSubmit={onSubmit}>
              <label className="block">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Email
                </span>
                <input
                  className="mt-2 w-full rounded-lg border border-[#d5cbbb] bg-white px-3 py-2.5 outline-none focus:border-transparent focus:ring-2"
                  style={{ ["--tw-ring-color" as string]: portal.accent }}
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Password
                </span>
                <input
                  className="mt-2 w-full rounded-lg border border-[#d5cbbb] bg-white px-3 py-2.5 outline-none focus:border-transparent focus:ring-2"
                  style={{ ["--tw-ring-color" as string]: portal.accent }}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>

              {error ? (
                <p className="rounded-lg bg-[#f8e4de] px-3 py-2 text-sm text-[#8a2f1d]">
                  {error}
                </p>
              ) : null}

              <button
                className="w-full rounded-lg py-3 font-semibold text-[#0b1c2c] disabled:opacity-60"
                style={{ background: portal.accent }}
                type="submit"
                disabled={loading}
              >
                {loading ? "Signing in…" : `Enter ${portal.title}`}
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
}
