export const BID_STATUSES = ["pending", "success", "failed", "expired", "scheduled_interview"] as const;

export type BidStatus = (typeof BID_STATUSES)[number];

export function bidStatusLabel(status: string) {
  if (status === "scheduled_interview") return "Scheduled interview";
  if (status === "success") return "Success";
  if (status === "failed") return "Failed";
  if (status === "expired") return "Expired";
  if (status === "pending") return "Pending";
  return "Pending";
}

export function normalizeBidStatus(value: string): BidStatus {
  if (value === "success" || value === "done") return "success";
  if (value === "scheduled_interview" || value === "interview") return "scheduled_interview";
  if (value === "failed" || value === "expired" || value === "pending") return value;
  return "pending";
}

export function countBidStatuses(statuses: string[]) {
  const counts = { total: statuses.length, success: 0, pending: 0, failed: 0, expired: 0, interview: 0 };
  for (const status of statuses) {
    const normalized = normalizeBidStatus(status);
    if (normalized === "scheduled_interview") counts.interview += 1;
    else counts[normalized] += 1;
  }
  return counts;
}
