import { useCallback, useState } from "react";
import {
  aerobicEngine,
  consistency,
  deepWork,
  hybridLoad,
  leanBulk,
  strengthVelocity,
  type Habit,
} from "../../../core/overview";
import type { OverviewView } from "../../../core/overview-view";
import { withRock, type WeekPlan } from "../../../core/week";
import { fetchOverview, saveWeekPlan } from "../../api";
import { Card } from "../../components/Card";
import { RemoteStatus, useRemote } from "../../components/useRemote";
import { ConsistencyMap } from "./ConsistencyMap";
import { FocusCard } from "./FocusCard";
import { HybridLoadCard } from "./HybridLoadCard";
import { LeadLagCards, type LeadLagSpec } from "./LeadLagCards";

const signed = (value: number, digits: number) =>
  `${value >= 0 ? "+" : ""}${value.toFixed(digits)}`;

function leadLagSpecs(view: OverviewView): LeadLagSpec[] {
  const { today, days, sets, sessions, plan } = view;
  return [
    {
      id: "bulk",
      domain: "Bulk",
      title: "Lean bulk",
      textClass: "text-strength",
      strokeClass: "stroke-strength",
      barClass: "bg-strength",
      card: leanBulk(days, today),
      formatLag: (kg) => `${kg.toFixed(1)} kg`,
      lagNote: (c) =>
        c.lag.change === null
          ? "7-day median · 14-day change missing"
          : `7-day median · ${signed(c.lag.change, 1)} kg in 14 days`,
      leadLabel: "On calorie target this week",
      leadUnit: "days",
    },
    {
      id: "strength",
      domain: "Strength",
      title: "Strength velocity",
      textClass: "text-strength",
      strokeClass: "stroke-strength",
      barClass: "bg-strength",
      card: strengthVelocity(sets, today, plan),
      formatLag: (pct) => `${signed(pct, 1)}%`,
      lagNote: () => "Estimated 1RM, top 3 lifts, 4 weeks",
      leadLabel: "Lifting sessions this week",
      leadUnit: "",
    },
    {
      id: "aerobic",
      domain: "Cardio",
      title: "Aerobic engine",
      textClass: "text-cardio",
      strokeClass: "stroke-cardio",
      barClass: "bg-cardio",
      card: aerobicEngine(sessions, today),
      formatLag: (ef) => ef.toFixed(2),
      lagNote: (c) =>
        c.lag.change === null
          ? "Zone 2 efficiency, 4-week average"
          : `Zone 2 efficiency · ${signed(c.lag.change, 2)} in 4 weeks`,
      leadLabel: "Zone 2 this week vs 4-week average",
      leadUnit: "min",
    },
    {
      id: "deep-work",
      domain: "Focus",
      title: "Deep work",
      textClass: "text-protocol",
      strokeClass: "stroke-protocol",
      barClass: "bg-protocol",
      card: deepWork(days, today, plan),
      formatLag: (blocks) => `${blocks} block${blocks === 1 ? "" : "s"}`,
      lagNote: (c) =>
        c.lag.target === null
          ? "This week"
          : `This week, target ${c.lag.target}`,
      leadLabel: "Big rocks done",
      leadUnit: "",
    },
  ];
}

/** The analytics half of Overview: lead-versus-lag cards, load timeline, this week's focus and the consistency map. */
export function OverviewInsights() {
  const { state, reload } = useRemote(fetchOverview, "overview");
  // Rock ticks show at once; the saved plan comes back on the next load.
  const [planEdit, setPlanEdit] = useState<WeekPlan | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const toggleRock = useCallback(
    (plan: WeekPlan, index: 0 | 1 | 2, done: boolean) => {
      const next = withRock(plan, index, { done });
      setPlanEdit(next);
      setSaveFailed(false);
      saveWeekPlan(next).catch((error: unknown) => {
        console.error("Saving the big rock failed", error);
        setPlanEdit(plan);
        setSaveFailed(true);
      });
    },
    [],
  );

  if (state.kind !== "ready")
    return <RemoteStatus state={state} what="overview" onRetry={reload} />;
  const view = state.data;
  const plan = planEdit ?? view.plan;
  const weeksOf = (habit: Habit) =>
    consistency(habit, view.sets, view.sessions, view.days, view.today);

  return (
    <div className="flex flex-col gap-4">
      <LeadLagCards specs={leadLagSpecs(view)} />
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <Card
          id="load-heading"
          domain="Load"
          title="Lifting and cardio, last 14 days"
          domainClass="text-strength"
          className="lg:col-span-8"
        >
          <HybridLoadCard
            load={hybridLoad(
              view.sets,
              view.sessions,
              view.muscleGroups,
              view.days,
              view.today,
            )}
          />
        </Card>
        <Card
          id="focus-heading"
          domain="Week"
          title="This week's focus"
          domainClass="text-protocol"
          className="lg:col-span-4"
        >
          <FocusCard
            plan={plan}
            onToggleRock={(index, done) => {
              if (plan) toggleRock(plan, index, done);
            }}
          />
          {saveFailed && (
            <p role="alert" className="text-sm text-bad">
              Couldn't save that. Check your connection and try again.
            </p>
          )}
        </Card>
      </div>
      <Card
        id="consistency-heading"
        domain="Habits"
        title="12-week consistency"
        domainClass="text-protocol"
      >
        <ConsistencyMap weeksOf={weeksOf} />
      </Card>
    </div>
  );
}
