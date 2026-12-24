import Link from "next/link";
import { PageTitle } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="mx-auto grid max-w-md gap-4 px-4 py-16">
      <PageTitle note="It may have been deleted, or the link may be wrong.">
        This page doesn&apos;t exist
      </PageTitle>
      <Link href="/" className="font-medium text-brand underline">
        Go to Today
      </Link>
    </main>
  );
}
