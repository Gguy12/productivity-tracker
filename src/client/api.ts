import { z } from "zod";
import { checkInSchema, checkInViewSchema, type CheckIn, type CheckInPatch, type CheckInView } from "../core/checkin";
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

export async function fetchCheckIn(): Promise<CheckInView> {
  const response = await fetch("/api/v1/checkin/today");
  if (!response.ok) throw new Error(`Check-in request failed with status ${response.status}`);
  return checkInViewSchema.parse(await response.json());
}

/** The server refused the check-in as invalid, so sending it again won't help. */
export class CheckInRejectedError extends Error {
  override name = "CheckInRejectedError";
}

export async function saveCheckIn(date: string, patch: CheckInPatch): Promise<CheckIn> {
  const response = await fetch(`/api/v1/checkin/${date}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (response.status === 400) throw new CheckInRejectedError(await response.text());
  if (!response.ok) throw new Error(`Saving the check-in failed with status ${response.status}`);
  return checkInSchema.parse(await response.json());
}
