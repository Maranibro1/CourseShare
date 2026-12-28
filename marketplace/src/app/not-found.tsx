import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="font-display text-6xl font-extrabold text-orange">404</p>
      <h1 className="mt-2 font-display text-2xl font-extrabold text-plum">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-plum/70">It may have been removed, or you may not have access to it.</p>
      <Link href="/" className="btn-primary mt-6">Back to the home feed</Link>
    </div>
  );
}
