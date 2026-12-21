import { z } from "zod";
import { todayViewSchema, type TodayView } from "../core/today";

export async function fetchToday(): Promise<TodayView> {
  const response = await fetch("/api/v1/today");
  if (!response.ok) {
    throw new Error(`Today request failed with status ${response.status}`);
  }
  return todayViewSchema.parse(await response.json());
}

export type Session = { kind: "signed-in"; demo: boolean } | { kind: "signed-out" };

const sessionSchema = z.object({ demo: z.boolean() });

export async function fetchSession(): Promise<Session> {
  const response = await fetch("/api/v1/me");
  if (response.status === 401) return { kind: "signed-out" };
  if (!response.ok) throw new Error(`Session request failed with status ${response.status}`);
  return { kind: "signed-in", demo: sessionSchema.parse(await response.json()).demo };
}

export async function signOut(): Promise<void> {
  const response = await fetch("/api/v1/auth/sign-out", { method: "POST" });
  if (!response.ok) throw new Error(`Sign-out failed with status ${response.status}`);
}

export async function deleteAllData(): Promise<void> {
  const response = await fetch("/api/v1/data", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: "DELETE" }),
  });
  if (!response.ok) throw new Error(`Delete failed with status ${response.status}`);
}
