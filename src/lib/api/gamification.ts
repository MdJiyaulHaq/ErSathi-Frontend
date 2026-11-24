/**
 * ErSathi DRF API client — streaks + leaderboards.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */

import { api } from "./client";

export interface Streak {
  id: number;
  user: number;
  current_count: number;
  longest_count: number;
  last_active_date: string;
}

export interface LeaderboardRow {
  id: number;
  user: number;
  user_name: string;
  avatar_url: string | null;
  period: "all_time" | "weekly" | "monthly";
  period_key: string;
  total_points: number;
  last_updated: string;
}

export interface ActivityDay {
  date: string; // YYYY-MM-DD
  count: number;
  level: number; // 0-5
}

/** GET /gamification/activity/heatmap/?days=365 — daily activity for the contribution grid. */
export async function getActivity(days: number = 365): Promise<ActivityDay[]> {
  return api.get<ActivityDay[]>(`/gamification/activity/heatmap/?days=${days}`);
}
