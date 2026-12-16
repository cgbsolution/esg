// A restatement request as the API sends it, shared by the periods screen and the request page.

export type Restatement = {
  id: string; periodMonth: string; periodLabel: string; plantId: string; siteName: string | null; metricCode: string; metricName: string | null;
  oldRecordId: string; newRecordId: string | null; newValue: number; newUnit: string; reason: string; requestedBy: string | null; requestedById: string;
  approver: string | null; approverId: string | null; status: string; decidedAt: string | null; decisionNote: string | null; diff: any; createdAt: string | null;
  /** A request from a feed (SafeOps360) names no approver: anyone who may approve restatements decides it, except the requester. */
  anyApprover?: boolean; origin?: string | null; groupKey?: string | null; sourceDetail?: SourceDetail | null;
};
export type SourceIncident = { ref: string; title: string | null; date: string | null; category: string | null; group: string | null; version: number | null; url: string };
export type SourceDetail = {
  system: string; site: string; month: string; approvedInSafeOps360: boolean; approvedAt: string | null; approvedValue: number | null; incidents: SourceIncident[];
};
export const approverText = (r: Pick<Restatement, "approver" | "anyApprover" | "status">) =>
  r.anyApprover && r.status === "REQUESTED" ? "Any restatement approver" : (r.approver ?? "—");
