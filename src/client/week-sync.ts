import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { localDateKey, type DateKey } from "../core/dates";
import { weekToPlan, weekToReview } from "../core/week";
import type { SyncState } from "./components/SyncNote";
import { createOutbox, parseJson } from "./outbox";

// Week plans and reviews are whole documents: the newest version replaces any waiting one.
const documents = createOutbox<unknown>(
  "week-outbox",
  z.unknown(),
  (_older, newer) => newer,
);
const SAVE_DELAY_MS = 600;
const currentWeeksSchema = z.object({
  planWeekStart: z.string(),
  reviewWeekStart: z.string(),
});

export type WeekKind = "plan" | "review";

function cacheKey(url: string) {
  return `cache:${url}`;
}

/** Fetches JSON and keeps a copy, so the screen still opens offline with the last answer. */
async function fetchWithCache<T>(
  url: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}`);
    const data = schema.parse(await response.json());
    localStorage.setItem(cacheKey(url), JSON.stringify(data));
    return data;
  } catch (error) {
    console.warn(`Using the copy on this device for ${url}`, error);
    const cached = schema.safeParse(
      parseJson(localStorage.getItem(cacheKey(url)) ?? "null"),
    );
    return cached.success ? cached.data : null;
  }
}

async function sendDocument(url: string, body: unknown): Promise<void> {
  const response = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  // The server refused it as invalid, so sending it again won't help.
  if (response.status === 400) {
    console.error(`Server refused ${url}; dropping it`, await response.text());
    return;
  }
  if (!response.ok)
    throw new Error(`Saving ${url} failed with status ${response.status}`);
}

function deviceToday(): DateKey {
  return localDateKey(
    new Date(),
    Intl.DateTimeFormat().resolvedOptions().timeZone,
  );
}

export function weekUrl(weekStart: DateKey, kind: WeekKind) {
  return `/api/v1/weeks/${weekStart}/${kind}`;
}

type Options<Answer, Doc> = {
  kind: WeekKind;
  answerSchema: z.ZodType<Answer>;
  docSchema: z.ZodType<Doc>;
  docOf: (answer: Answer) => Doc;
  withDoc: (answer: Answer, doc: Doc) => Answer;
  offlineAnswer: (weekStart: DateKey) => Answer;
};

export type WeekDocState<Answer> =
  | { kind: "loading" }
  | { kind: "ready"; answer: Answer };

/** Loads this week's plan or review, keeps edits on the device, and sends them when possible. */
export function useWeekDocument<Answer, Doc>(options: Options<Answer, Doc>) {
  // The options are pure settings that never change for a screen, so the first ones are kept.
  const [settings] = useState(options);
  const [state, setState] = useState<WeekDocState<Answer>>({ kind: "loading" });
  const [sync, setSync] = useState<SyncState>("idle");
  const [url, setUrl] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    setSync("saving");
    setSync((await documents.flush(sendDocument)) ? "saved" : "waiting");
  }, []);

  useEffect(() => {
    let cancelled = false;
    const { kind, answerSchema, docSchema, withDoc, offlineAnswer } = settings;
    const load = async () => {
      const weeks = await fetchWithCache(
        "/api/v1/weeks/current",
        currentWeeksSchema,
      );
      const weekStart = weeks
        ? kind === "plan"
          ? weeks.planWeekStart
          : weeks.reviewWeekStart
        : (kind === "plan" ? weekToPlan : weekToReview)(deviceToday());
      const docUrl = weekUrl(weekStart, kind);
      const answer =
        (await fetchWithCache(docUrl, answerSchema)) ??
        offlineAnswer(weekStart);
      const waiting = docSchema.safeParse(documents.pending()[docUrl]);
      return {
        docUrl,
        answer: waiting.success ? withDoc(answer, waiting.data) : answer,
      };
    };
    void load().then(({ docUrl, answer }) => {
      if (cancelled) return;
      setUrl(docUrl);
      setState({ kind: "ready", answer });
    });
    return () => {
      cancelled = true;
    };
  }, [settings]);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener("online", onOnline);
    return () => {
      window.removeEventListener("online", onOnline);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [flush]);

  const update = useCallback(
    (doc: Doc, { now = false } = {}) => {
      if (state.kind !== "ready" || url === null) return;
      setState({ kind: "ready", answer: settings.withDoc(state.answer, doc) });
      documents.queue(url, doc);
      if (timer.current) clearTimeout(timer.current);
      if (now) void flush();
      else timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [state, url, flush, settings],
  );

  const doc = state.kind === "ready" ? settings.docOf(state.answer) : null;
  return { state, doc, sync, update };
}
