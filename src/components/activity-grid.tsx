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

The grid uses 4 levels (0-4) based on activity count:
- 0: no activity
- 1: 1 activity
- 2: 2-4 activities
- 3: 5-9 activities
- 4: 10+ activities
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
  // Frontend uses maxLevel=4, so backend level 5 clamps to 4
  const calendarData = data.map((day) => ({
    date: day.date,
    count: day.count,
    level: Math.min(day.level, 4),
  }));

  // Brand color theme — 4 green shades + empty (maxLevel=4)
  const theme = {
    light: ["#ebedf0", "#b7e4c7", "#7bc96f", "#2d8a4e", "#1a5c34"],
    dark: ["#161b22", "#0e4429", "#006d32", "#26a641", "#39d353"],
  };

  // Block sizing — calibrated to fit 365-day grid in PageContainer (max-w-3xl = 768px)
  // 365d ≈ 53 weeks × (11px block + 2px margin) = 689px calendar width
  // Weekday labels add ~35px → total ~724px
  // Container content area: 768px - 40px padding (p-5) = 728px
  // Result: 724px fits within 728px with 4px margin
  const LONG_RANGE_DAYS = 300;
  const blockSize = days > LONG_RANGE_DAYS ? 11 : 12;
  const blockMargin = days > LONG_RANGE_DAYS ? 2 : 4;

  return (
    <div className={CARD + " overflow-x-hidden p-3 md:p-5 " + className} data-testid="activity-grid">
      <ActivityCalendar
        data={calendarData}
        theme={theme}
        maxLevel={4}
        blockSize={blockSize}
        blockMargin={blockMargin}
        blockRadius={2}
        fontSize={11}
        showWeekdayLabels
        showMonthLabels
        colorScheme="light"
        tooltips={{
          activity: {
            text: (activity) => {
              const date = new Date(activity.date + "T00:00:00");
              const formatted = date.toLocaleDateString("en-US", {
                month: "long",
                day: "numeric",
                year: "numeric",
              });
              if (activity.count === 0) return `No activity on ${formatted}`;
              const noun = activity.count === 1 ? "activity" : "activities";
              return `${activity.count} ${noun} on ${formatted}`;
            },
          },
        }}
      />
    </div>
  );
}
