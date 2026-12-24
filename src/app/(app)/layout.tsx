import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { requireUser } from "@/lib/auth";
import { config } from "@/lib/config";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          <p className="font-semibold text-brand">{config().appName}</p>
          <Nav isHost={user.isHost} />
        </div>
      </header>
      <main className="mx-auto grid max-w-3xl gap-6 px-4 pt-6 pb-28 sm:pt-8 sm:pb-12">
        {children}
      </main>
    </>
  );
}
