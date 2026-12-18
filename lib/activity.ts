import { prisma } from "@/lib/prisma";

export const HISTORY_LIMIT = 100;

export type ActivityActor = {
  id: string;
  name: string;
};

export async function recordActivity(input: {
  actorId?: string;
  actorName?: string;
  action: string;
  detail?: string;
  at?: Date;
}) {
  try {
    await prisma.activity.create({
      data: {
        at: input.at,
        actorId: input.actorId?.trim() ?? "",
        actorName: input.actorName?.trim() ?? "",
        action: input.action.trim(),
        detail: (input.detail ?? "").trim().slice(0, 500),
      },
    });
    await trimHistory();
  } catch {
    // History should not block the action that created it.
  }
}

export async function trimHistory() {
  await prisma.activity.deleteMany({ where: { action: "Bid pending" } });
  const keep = await prisma.activity.findMany({
    orderBy: [{ at: "desc" }, { id: "desc" }],
    take: HISTORY_LIMIT,
    select: { id: true },
  });
  if (keep.length < HISTORY_LIMIT) return;
  await prisma.activity.deleteMany({
    where: { id: { notIn: keep.map((row) => row.id) } },
  });
}

export function jobActivityDetail(company: string, role: string, profileName = "") {
  const job = [company.trim(), role.trim()].filter(Boolean).join(" — ") || "Job";
  const profile = profileName.trim();
  return profile ? `${profile} · ${job}` : job;
}

export function bidAction(status: string) {
  if (status === "scheduled_interview" || status === "interview") return "Scheduled interview";
  if (status === "success" || status === "done") return "Bid success";
  if (status === "failed") return "Bid failed";
  if (status === "expired") return "Bid expired";
  return "Bid pending";
}
