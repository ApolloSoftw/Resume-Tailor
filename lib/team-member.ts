export function memberInput(body: { name?: string; email?: string; password?: string; approved?: boolean }) {
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  if (!name || !email || !password || typeof body.approved !== "boolean") return null;
  return { name: name.slice(0, 120), email, password, approved: body.approved };
}

export const memberSelect = { id: true, name: true, email: true, password: true, approved: true } as const;
