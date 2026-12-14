import Link from "next/link";
import { PORTALS } from "@/lib/portals";

const portals = [PORTALS.admin, PORTALS.jobgather, PORTALS.bid];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-[#0b1c2c] px-6 py-16 text-[#f4efe6]">
      <div className="mx-auto max-w-5xl">
        <p className="sans text-xs tracking-[0.28em] uppercase text-[#c9a227]">
          Apollo Resume
        </p>
        <h1 className="mt-4 text-5xl">Resume Tailor</h1>
        <p className="mt-4 max-w-2xl text-lg leading-8 text-[#d7cfc2]">
          Choose a workspace. Each portal has its own login and permissions,
          and all three share one database.
        </p>
        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {portals.map((portal) => (
            <Link
              key={portal.key}
              href={portal.loginPath}
              className="rounded-2xl border border-white/10 bg-[#13293d] p-6 transition hover:border-white/30"
            >
              <h2 className="text-2xl">{portal.title}</h2>
              <p className="mt-3 text-[#c9d3dd]">{portal.subtitle}</p>
              <p
                className="sans mt-6 text-sm font-semibold"
                style={{ color: portal.accent }}
              >
                Sign in →
              </p>
            </Link>
          ))}
        </div>
      </div>
    </main>
  );
}
