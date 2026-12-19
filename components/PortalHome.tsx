import { clearSession, type SessionUser } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export function PortalHome({
  portalKey,
  user,
}: {
  portalKey: keyof typeof PORTALS;
  user: SessionUser;
}) {
  const portal = PORTALS[portalKey];

  async function logout() {
    "use server";
    await clearSession(portal.role);
    redirect(portal.loginPath);
  }

  return (
    <main className="min-h-screen bg-[#f4efe6] text-[#102033]">
      <header className="flex items-center justify-between border-b border-[#ddd3c4] bg-[#0b1c2c] px-6 py-4 text-[#f4efe6]">
        <div>
          <p className="sans text-xs tracking-[0.24em] uppercase text-[#c9a227]">
            Apollo Resume
          </p>
          <h1 className="text-2xl">{portal.title}</h1>
        </div>
        <form action={logout}>
          <button
            className="sans whitespace-nowrap rounded-md px-4 py-2 text-sm font-semibold text-[#0b1c2c]"
            style={{ background: portal.accent }}
            type="submit"
          >
            Sign out
          </button>
        </form>
      </header>
      <section className="mx-auto max-w-3xl px-6 py-16">
        <p className="sans text-sm uppercase tracking-[0.18em] text-[#6b7c8d]">
          Signed in as {user.email}
        </p>
        <h2 className="mt-4 text-3xl">Welcome, {user.name}</h2>
        <p className="mt-4 max-w-xl text-lg leading-8 text-[#3f5163]">
          This {portal.title.toLowerCase()} workspace is ready. Additional
          features will be added next.
        </p>
      </section>
    </main>
  );
}
