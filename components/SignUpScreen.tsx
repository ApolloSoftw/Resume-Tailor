"use client";

import { FormEvent, useState } from "react";
import type { PORTALS } from "@/lib/portals";

type Portal = (typeof PORTALS)[keyof typeof PORTALS];

export function SignUpScreen({ portal }: { portal: Portal }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not create this account.");
        return;
      }
      setDone(true);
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
          <p className="sans text-xs tracking-[0.28em] uppercase text-[#c9a227]">Apollo Resume</p>
          <div>
            <h1 className="max-w-md text-5xl leading-tight">Create an account</h1>
            <p className="mt-5 max-w-md text-lg leading-8 text-[#d7cfc2]">
              An admin reviews each new account before it can sign in.
            </p>
          </div>
          <p className="sans text-sm text-[#8ea0b3]">apolloresume.com/signup</p>
        </section>

        <section className="flex items-center justify-center p-6 sm:p-10">
          <div
            className="w-full max-w-md rounded-2xl bg-[#f4efe6] p-8 text-[#102033] shadow-2xl"
            style={{ boxShadow: `0 24px 80px ${portal.accentSoft}` }}
          >
            <p className="sans mb-2 text-xs tracking-[0.22em] uppercase lg:hidden">Apollo Resume</p>
            <h2 className="text-3xl">Sign up</h2>
            <p className="sans mt-2 text-sm text-[#4d6275]">
              Enter your name, email, and password. An admin will approve the account.
            </p>

            {done ? (
              <div className="sans mt-8 space-y-5">
                <p className="rounded-lg bg-[#e7f0e4] px-3 py-2 text-sm text-[#1d4d32]">
                  Your account is waiting for an admin to approve it. You can sign in after it is approved.
                </p>
                <a
                  className="block w-full rounded-lg py-3 text-center font-semibold text-[#0b1c2c]"
                  style={{ background: portal.accent }}
                  href={portal.loginPath}
                >
                  Back to sign in
                </a>
              </div>
            ) : (
              <form className="sans mt-8 space-y-5" onSubmit={onSubmit}>
                <label className="block">
                  <span className="text-xs font-semibold tracking-wide uppercase">Full name</span>
                  <input
                    className="mt-2 w-full rounded-lg border border-[#d5cbbb] bg-white px-3 py-2.5 outline-none focus:border-neutral-800"
                    type="text"
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold tracking-wide uppercase">Email</span>
                  <input
                    className="mt-2 w-full rounded-lg border border-[#d5cbbb] bg-white px-3 py-2.5 outline-none focus:border-neutral-800"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold tracking-wide uppercase">Password</span>
                  <input
                    className="mt-2 w-full rounded-lg border border-[#d5cbbb] bg-white px-3 py-2.5 outline-none focus:border-neutral-800"
                    type="password"
                    autoComplete="new-password"
                    minLength={6}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                </label>
                {error ? <p className="rounded-lg bg-[#f8e4de] px-3 py-2 text-sm text-[#8a2f1d]">{error}</p> : null}
                <button
                  className="w-full rounded-lg py-3 font-semibold text-[#0b1c2c] disabled:opacity-60"
                  style={{ background: portal.accent }}
                  type="submit"
                  disabled={loading}
                >
                  {loading ? "Creating account…" : "Create account"}
                </button>
                <a className="block text-center text-sm font-semibold text-[#4d6275]" href={portal.loginPath}>
                  Already have an account? Sign in
                </a>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
