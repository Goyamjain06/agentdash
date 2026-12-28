import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-semibold">This page doesn&apos;t exist</h1>
        <p className="mt-2 text-soft">The link may be old, or the address has a typo.</p>
        <Link href="/dashboard" className="btn btn-primary mt-6">Open the dashboard</Link>
      </div>
    </main>
  );
}
