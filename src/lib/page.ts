import "server-only";
import { db } from "@/db";
import { requireUser } from "./auth";
import { nowIn } from "./dates";
import { chooseTerm, listTerms } from "./terms";
import { loadTerm } from "./timetable";

/** The student, the time where they are, and the term a page should show. */
export async function loadPage(askedTerm?: string | string[]) {
  const user = await requireUser();
  const now = nowIn(user.timezone);
  const terms = await listTerms(db(), user.id);
  const term = chooseTerm(terms, now.date, typeof askedTerm === "string" ? askedTerm : undefined);
  const loaded = term ? await loadTerm(db(), user.id, term, now) : null;
  return { user, now, terms, loaded };
}
