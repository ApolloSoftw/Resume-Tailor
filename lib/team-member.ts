import { asPermissions } from "@/lib/account-permissions";

export function memberInput(body: { name?: string; email?: string; password?: string; approved?: boolean }) {
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  if (!name || !email || !password || typeof body.approved !== "boolean") return null;
  return { name: name.slice(0, 120), email, password, approved: body.approved };
}

export const memberSelect = {
  id: true,
  name: true,
  email: true,
  password: true,
  approved: true,
  permission: true,
  _count: { select: { profiles: true } },
} as const;

export function presentMember(account: {
  id: string;
  name: string;
  email: string;
  password: string;
  approved: boolean;
  permission: unknown;
  _count: { profiles: number };
}) {
  const permission = asPermissions(account.permission);
  return {
    id: account.id,
    name: account.name,
    email: account.email,
    password: account.password,
    approved: account.approved,
    permission,
    profileCount: permission.includes("admin") ? account._count.profiles : 0,
  };
}
