"use client";

import { useEffect, useState } from "react";
import { ActivityCalendar } from "react-activity-calendar";
import { getActivity, ActivityDay } from "@/lib/api";
import { Skeleton } from "@/components/skeleton";
import { CARD } from "@/lib/styles";

interface ActivityGridProps {
  days?: number;
  className?: string;
}

/** GitHub-style contribution heatmap showing daily learning activity.

The grid uses 5 levels (0-4) based on activity count:
- 0: no activity
- 1: 1 activity
- 2: 2-4 activities
- 3: 5-9 activities
- 4: 10-19 activities
- 5: 20+ activities (special accent)
*/
export function ActivityGrid({ days = 365, className }: ActivityGridProps) {
  const [data, setData] = useState<ActivityDay[] | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    getActivity(days)
      .then(setData)
      .catch(() => setError(true));
  }, [days]);

  if (error) {
    return (
      <div className={CARD + " p-6 " + className}>
        <p className="text-[13px] text-ink-secondary">
          Couldn&apos;t load activity — check your connection and refresh.
        </p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className={CARD + " p-6 " + className}>
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  // Map backend levels (0-5) to react-activity-calendar format
  // The package expects { date, count, level } with level 0-4 by default
  // We'll use maxLevel=5 to support our 6-level scheme
  const calendarData = data.map((day) => ({
    date: day.date,
    count: day.count,
    level: day.level,
  }));

  // Brand color theme — accent/mint for learning activity
  // 6 colors required for maxLevel=5 (levels 0-5)
  const theme = {
    light: ["#ebedf0", "#c6e48b", "#7bc96f", "#239a3b", "#196127", "#0d3d1a"],
    dark: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353", "#7ee787"],
  };

  return (
    <div className={CARD + " p-6 " + className} data-testid="activity-grid">
      <ActivityCalendar
        data={calendarData}
        theme={theme}
        maxLevel={5}
        showWeekdayLabels
        showMonthLabels
        colorScheme="light"
      />
    </div>
  );
}
