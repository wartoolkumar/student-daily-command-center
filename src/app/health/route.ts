import { db } from "@/db";
import { getInstance } from "@/lib/accounts";

export const dynamic = "force-dynamic";

/** For Docker and uptime checks. Reports nothing about the install itself. */
export async function GET() {
  try {
    await getInstance(db());
    return Response.json({ ok: true });
  } catch (error) {
    console.error("Health check failed", error);
    return Response.json({ ok: false }, { status: 503 });
  }
}
