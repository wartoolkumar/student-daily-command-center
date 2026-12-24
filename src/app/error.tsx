"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-md gap-4 px-4 py-16">
      <h1 className="text-2xl font-semibold">Something went wrong</h1>
      <p>Nothing you saved earlier is lost. If this keeps happening, tell whoever hosts this app.</p>
      <button
        type="button"
        onClick={reset}
        className="justify-self-start rounded-lg bg-brand px-5 py-2.5 font-medium text-on-brand"
      >
        Try again
      </button>
    </main>
  );
}
