import { db } from "@/db";
import { exportAccount } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";

export async function GET() {
  const user = await requireUser();
  const data = await exportAccount(db(), user);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-data-${data.exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
