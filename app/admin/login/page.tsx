import type { Metadata } from "next";

export const metadata: Metadata = { title: "Admin · Somewhere Good", robots: { index: false } };

const ERRORS: Record<string, string> = {
  wrong: "That password is not right.",
  limit: "Too many attempts. Wait a few minutes.",
  config: "ADMIN_PASSWORD is not set on the server.",
};

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="mx-auto max-w-[400px] px-5 py-16">
      <h1 className="font-serif text-3xl text-red">Team login</h1>
      <form action="/api/admin/login" method="post" className="mt-6 space-y-4">
        <label htmlFor="password" className="block text-sm font-medium">
          Password
        </label>
        <input id="password" name="password" type="password" required autoComplete="current-password" className="w-full rounded-control border-[1.5px] border-line bg-paper px-3.5 py-3 focus:border-red focus:outline-none" />
        {error && ERRORS[error] && <p className="text-sm text-red" role="alert">{ERRORS[error]}</p>}
        <button type="submit" className="rounded-full bg-red px-6 py-3 font-semibold text-white hover:bg-red-dark">
          Log in
        </button>
      </form>
    </main>
  );
}
