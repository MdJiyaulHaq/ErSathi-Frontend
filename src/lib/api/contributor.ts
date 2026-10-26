/**
 * ErSathi DRF API client — contributor program.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api } from "./client";

export type RoleTarget = "contributor" | "content_manager";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface RoleApplication {
  id: string;
  target_role: RoleTarget;
  motivation: string;
  status: ApplicationStatus;
  decision_note: string;
  decided_by_name: string;
  decided_at: string | null;
  created_at: string;
}

/** GET /role-applications/me/ — role + daily-usage summary driving the
 *  settings "Contributor program" card. */
export interface ContributorProgramStatus {
  applications: RoleApplication[];
  is_contributor: boolean;
  is_verified_contributor: boolean;
  is_content_manager: boolean;
  /** Wider than the CM group — admins/superusers can decide too. */
  can_review: boolean;
  contributions_today: number;
  /** null = unlimited (staff); 0 = cannot contribute */
  contribution_cap: number | null;
  reviews_today: number;
  review_cap: number | null;
  /** Identity fields the role gate requires — server echoes human labels. */
  profile: { complete: boolean; missing: string[] };
}

export function getContributorStatus(): Promise<ContributorProgramStatus> {
  return api.get("/role-applications/me/");
}

export function applyForRole(payload: {
  target_role: RoleTarget;
  motivation?: string;
}): Promise<RoleApplication> {
  return api.post("/role-applications/", payload);
}
