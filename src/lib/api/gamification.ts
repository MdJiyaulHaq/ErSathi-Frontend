/**
 * ErSathi DRF API client — streaks + leaderboards.
 * Transport lives in client.ts; index.ts re-exports everything so
 * consumers keep `from "@/lib/api"`.
 */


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
