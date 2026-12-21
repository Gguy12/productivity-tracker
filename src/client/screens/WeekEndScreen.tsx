import { useState, type ReactNode } from "react";
import { z } from "zod";
import { percentChange } from "../../core/readiness";
import {
  emptyReview,
  RULE_VERDICTS,
  scorecardSchema,
  weekPlanSchema,
  weekReviewMarkdown,
  weekReviewSchema,
  type Scorecard,
  type WeekPlan,
  type WeekReview,
} from "../../core/week";
import { Chip, TextArea } from "../components/fields";
import { ScorePicker } from "../components/ScorePicker";
import { WeekHistory } from "./WeekHistory";
import { Wizard } from "../components/Wizard";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "../styles";
import { useWeekDocument } from "../week-sync";
import { weekLabel } from "./WeekStartScreen";

const answerSchema = z.object({
  review: weekReviewSchema,
  plan: weekPlanSchema.nullable(),
  scorecard: scorecardSchema.nullable(),
});
type Answer = z.infer<typeof answerSchema>;

const VERDICT_LABELS: Record<(typeof RULE_VERDICTS)[number], string> = {
  keep: "Worked, keep",
  tweak: "Tweak trigger",
  drop: "Drop",
};

export function WeekEndScreen() {
  const {
    state,
    doc: review,
    sync,
    update,
  } = useWeekDocument<Answer, WeekReview>({
    kind: "review",
    answerSchema,
    docSchema: weekReviewSchema,
    docOf: (answer) => answer.review,
    withDoc: (answer, doc) => ({ ...answer, review: doc }),
    offlineAnswer: (weekStart) => ({
      review: emptyReview(weekStart, 0),
      plan: null,
      scorecard: null,
    }),
  });

  if (state.kind === "loading" || review === null) {
    return (
      <p role="status" className="text-sm text-muted">
        Loading week end…
      </p>
    );
  }

  const { plan, scorecard } = state.answer;
  const set = (changes: Partial<WeekReview>) => {
    update({ ...review, ...changes });
  };

  return (
    <div className="flex flex-col gap-6">
      <Wizard
        domain="Week end"
        title="Debrief"
        subtitle={weekLabel(review.weekStart)}
        targetMin={10}
        sync={sync}
        steps={[
          {
            title: "Scorecard",
            content: <ScorecardStep scorecard={scorecard} plan={plan} />,
          },
          {
            title: "Diagnosis",
            content: (
              <>
                <ScorePicker
                  label="Energy and recovery"
                  value={review.energyScore}
                  onPick={(energyScore) => {
                    set({ energyScore });
                  }}
                />
                <ScorePicker
                  label="Training quality"
                  value={review.trainingScore}
                  onPick={(trainingScore) => {
                    set({ trainingScore });
                  }}
                />
                <ScorePicker
                  label="Focus and discipline"
                  value={review.focusScore}
                  onPick={(focusScore) => {
                    set({ focusScore });
                  }}
                />
                <TextArea
                  label="Did any input fail to give the result you expected, or did training and work collide?"
                  value={review.diagnosis}
                  maxLength={600}
                  onChange={(diagnosis) => {
                    set({ diagnosis });
                  }}
                />
              </>
            ),
          },
          {
            title: "Rules and reflection",
            content: <ReflectionStep review={review} plan={plan} set={set} />,
          },
          {
            title: "Close",
            content: (
              <CloseStep review={review} plan={plan} scorecard={scorecard} />
            ),
          },
        ]}
        finish={
          <button
            type="button"
            className={PRIMARY_BUTTON}
            onClick={() => {
              update(
                { ...review, savedAtUtc: new Date().toISOString() },
                { now: true },
              );
            }}
          >
            {review.savedAtUtc === null ? "Save debrief" : "Save again"}
          </button>
        }
      />
      <div className="mx-auto w-full max-w-[720px]">
        <WeekHistory />
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2 last:border-b-0">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-right font-mono text-sm tabular-nums">{children}</dd>
    </div>
  );
}

function Missing({ why }: { why: string }) {
  return <span className="font-sans text-muted">Missing · {why}</span>;
}

function signed(value: number, unit: string): string {
  return `${value < 0 ? "−" : "+"}${Math.abs(value)}${unit}`;
}

function ScorecardStep({
  scorecard,
  plan,
}: {
  scorecard: Scorecard | null;
  plan: WeekPlan | null;
}) {
  if (scorecard === null) {
    return (
      <p className="text-sm text-muted">
        The scorecard needs a connection. Your answers in the next steps are
        kept on this device.
      </p>
    );
  }
  const {
    hrvAvgMs,
    hrvBaselineMs,
    weightMedianKg,
    weightChangeKg,
    deepWorkBlocks,
    fuelTargetDays,
  } = scorecard;
  return (
    <dl className="flex flex-col">
      <Row label="Lifts and records">
        <Missing why="comes with LiftTrack import" />
      </Row>
      <Row label="Zone 2 vs harder minutes">
        <Missing why="comes with Garmin sync" />
      </Row>
      <Row label="7-day median weight">
        {weightMedianKg === null ? (
          <Missing why="no weigh-ins" />
        ) : (
          `${weightMedianKg} kg${weightChangeKg === null ? "" : ` (${signed(weightChangeKg, " kg")})`}`
        )}
      </Row>
      <Row label="Fuel target">
        {fuelTargetDays.logged === 0 ? (
          <Missing why="not logged" />
        ) : (
          `${fuelTargetDays.hit}/${fuelTargetDays.logged} days`
        )}
      </Row>
      <Row label="Morning protocol">{scorecard.morningProtocolDays}/7 days</Row>
      <Row label="Keystones">
        {scorecard.keystonePct === null ? (
          <Missing why="not logged" />
        ) : (
          `${scorecard.keystonePct}%`
        )}
      </Row>
      <Row label="Deep work blocks">
        {deepWorkBlocks.done}
        {deepWorkBlocks.target === null ? "" : `/${deepWorkBlocks.target}`}
      </Row>
      <Row label="HRV vs 30-day baseline">
        {hrvAvgMs === null || hrvBaselineMs === null ? (
          <Missing why="not enough readings" />
        ) : (
          `${Math.round(hrvAvgMs)} ms (${signed(Math.round(percentChange(hrvAvgMs, hrvBaselineMs)), "%")})`
        )}
      </Row>
      <Row label="Big rocks">
        {scorecard.bigRocks === null || plan === null ? (
          <Missing why="no plan locked" />
        ) : (
          `${scorecard.bigRocks.done}/${scorecard.bigRocks.total}`
        )}
      </Row>
    </dl>
  );
}

function ReflectionStep({
  review,
  plan,
  set,
}: {
  review: WeekReview;
  plan: WeekPlan | null;
  set: (changes: Partial<WeekReview>) => void;
}) {
  const rules = plan?.ifThenRules ?? [];
  return (
    <>
      {rules.map((rule, i) => (
        <div
          key={i}
          role="group"
          aria-label={`Rule ${i + 1}`}
          className="flex flex-col gap-2"
        >
          <p className="text-sm">
            IF {rule.ifCue} THEN {rule.thenAction}
          </p>
          <div className="flex flex-wrap gap-2">
            {RULE_VERDICTS.map((verdict) => (
              <Chip
                key={verdict}
                label={VERDICT_LABELS[verdict]}
                pressed={review.ruleAudits[i] === verdict}
                onToggle={() => {
                  const ruleAudits = rules.map((_, index) =>
                    index === i ? verdict : (review.ruleAudits[index] ?? null),
                  );
                  set({ ruleAudits });
                }}
              />
            ))}
          </div>
        </div>
      ))}
      <TextArea
        label="Biggest win"
        value={review.biggestWin}
        maxLength={280}
        onChange={(biggestWin) => {
          set({ biggestWin });
        }}
      />
      <TextArea
        label="Biggest friction"
        value={review.biggestFriction}
        maxLength={280}
        onChange={(biggestFriction) => {
          set({ biggestFriction });
        }}
      />
      <TextArea
        label="One system upgrade for next week"
        value={review.nextWeekUpgrade}
        maxLength={280}
        onChange={(nextWeekUpgrade) => {
          set({ nextWeekUpgrade });
        }}
      />
    </>
  );
}

function CloseStep({
  review,
  plan,
  scorecard,
}: {
  review: WeekReview;
  plan: WeekPlan | null;
  scorecard: Scorecard | null;
}) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const markdown =
    scorecard === null ? null : weekReviewMarkdown(review, plan, scorecard);
  return (
    <>
      <p className="text-sm text-muted">
        {review.savedAtUtc === null
          ? "Save to archive this week."
          : "Saved. Next week's start will show your system upgrade."}
      </p>
      {markdown !== null && (
        <button
          type="button"
          className={`self-start ${SECONDARY_BUTTON}`}
          onClick={() => {
            navigator.clipboard.writeText(markdown).then(
              () => {
                setCopy("copied");
              },
              (error: unknown) => {
                console.error("Copying failed", error);
                setCopy("failed");
              },
            );
          }}
        >
          Copy as Obsidian Markdown
        </button>
      )}
      {copy === "copied" && (
        <p role="status" className="text-sm text-muted">
          Copied.
        </p>
      )}
      {copy === "failed" && (
        <p role="alert" className="text-sm text-bad">
          Couldn't copy. Your browser blocked the clipboard.
        </p>
      )}
    </>
  );
}
