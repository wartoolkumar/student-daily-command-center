import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { createSession, endSession, findSessionUser, hasAnyUser } from "./accounts";
import { config } from "./config";

const COOKIE = "session";

export async function sessionToken() {
  return (await cookies()).get(COOKIE)?.value;
}

export const getUser = cache(async () => {
  const token = await sessionToken();
  return token ? findSessionUser(db(), token) : null;
});

/** Call this in every private page and action. Layouts alone don't protect them. */
export async function requireUser() {
  const user = await getUser();
  if (user) return user;
  redirect((await hasAnyUser(db())) ? "/sign-in" : "/setup");
}

export async function requireHost() {
  const user = await requireUser();
  if (!user.isHost) redirect("/");
  return user;
}

export async function startSession(userId: string) {
  const { token, expiresAt } = await createSession(db(), userId);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config().secureCookies,
    path: "/",
    expires: new Date(expiresAt),
  });
}

export async function stopSession() {
  const token = await sessionToken();
  if (token) await endSession(db(), token);
  (await cookies()).delete(COOKIE);
}
