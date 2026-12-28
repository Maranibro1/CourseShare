"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="font-display text-2xl font-extrabold text-plum">Something went wrong</h1>
      <p className="mt-2 text-plum/70">Nothing was lost. Please try again; if it keeps happening, wait a minute and refresh.</p>
      <button onClick={reset} className="btn-primary mt-6">Try again</button>
    </div>
  );
}
