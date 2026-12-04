import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { ADMIN_COOKIE, verifyAdminToken } from "@/lib/admin-auth";
import { getDb } from "@/lib/db/client";
import { events, paidRequests, searches } from "@/lib/db/schema";
import type { Plan } from "@/lib/plan/types";

export const metadata: Metadata = { title: "Admin · Somewhere Good", robots: { index: false } };
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;
const LIST_LIMIT = 50;
const STATUSES = ["new", "in_progress", "sent"] as const;

async function requireAdmin(): Promise<void> {
  const token = (await cookies()).get(ADMIN_COOKIE)?.value;
  if (!verifyAdminToken(token, process.env.ADMIN_PASSWORD, Date.now())) redirect("/admin/login");
}

async function updateStatus(formData: FormData) {
  "use server";
  await requireAdmin();
  const parsed = z.object({ id: z.string().uuid(), status: z.enum(STATUSES) }).safeParse({ id: formData.get("id"), status: formData.get("status") });
  const db = getDb();
  if (!parsed.success || !db) return;
  await db.update(paidRequests).set({ status: parsed.data.status }).where(eq(paidRequests.id, parsed.data.id));
  revalidatePath("/admin");
}

interface VariantRow {
  variant: string;
  searches: number;
  completed: number;
  diveDeeper: number;
  paid: number;
  helpfulYes: number;
  helpfulNo: number;
}

/** Side-by-side numbers per product version (Git branch) for the A/B test. */
async function byVariant(since: Date): Promise<VariantRow[]> {
  const db = getDb();
  if (!db) return [];
  const variantOf = (col: typeof searches.variant | typeof events.variant) => sql<string>`coalesce(${col}, 'unknown')`;
  const [searchRows, eventRows] = await Promise.all([
    db
      .select({
        variant: variantOf(searches.variant),
        total: count(),
        completed: sql<number>`count(*) filter (where ${searches.status} = 'ok' and ${searches.parentSearchId} is null)`,
      })
      .from(searches)
      .where(gte(searches.createdAt, since))
      .groupBy(variantOf(searches.variant)),
    db
      .select({
        variant: variantOf(events.variant),
        diveDeeper: sql<number>`count(*) filter (where ${events.name} = 'dive_deeper_click')`,
        paid: sql<number>`count(*) filter (where ${events.name} = 'paid_submitted')`,
        yes: sql<number>`count(*) filter (where ${events.name} = 'plan_feedback' and ${events.props}->>'value' = 'yes')`,
        no: sql<number>`count(*) filter (where ${events.name} = 'plan_feedback' and ${events.props}->>'value' = 'no')`,
      })
      .from(events)
      .where(gte(events.createdAt, since))
      .groupBy(variantOf(events.variant)),
  ]);
  const names = [...new Set([...searchRows.map((r) => r.variant), ...eventRows.map((r) => r.variant)])].sort();
  return names.map((variant) => {
    const s = searchRows.find((r) => r.variant === variant);
    const e = eventRows.find((r) => r.variant === variant);
    return {
      variant,
      searches: Number(s?.total ?? 0),
      completed: Number(s?.completed ?? 0),
      diveDeeper: Number(e?.diveDeeper ?? 0),
      paid: Number(e?.paid ?? 0),
      helpfulYes: Number(e?.yes ?? 0),
      helpfulNo: Number(e?.no ?? 0),
    };
  });
}

function VariantTable({ rows }: { rows: VariantRow[] }) {
  if (rows.length === 0) return null;
  const cells = ["Version", "Searches", "Plans made", "Dive deeper clicks", "Paid requests", "Helpful yes / no"];
  return (
    <section>
      <h2 className="font-serif text-2xl text-red">By version (last 30 days)</h2>
      <p className="mt-1 text-sm text-muted">Version = the branch that served the visitor: version-a, version-b, main or local.</p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>{cells.map((c) => <th key={c} className="py-2 pr-4">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.variant} className="border-t border-line">
                <td className="py-2 pr-4 font-semibold">{r.variant}</td>
                <td className="py-2 pr-4">{r.searches}</td>
                <td className="py-2 pr-4">{r.completed}</td>
                <td className="py-2 pr-4">{r.diveDeeper}</td>
                <td className="py-2 pr-4">{r.paid}</td>
                <td className="py-2 pr-4">{r.helpfulYes} / {r.helpfulNo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

async function kpis(since: Date) {
  const db = getDb();
  if (!db) return null;
  const [[all], [ok], [paid], [maps]] = await Promise.all([
    db.select({ n: count() }).from(searches).where(gte(searches.createdAt, since)),
    db.select({ n: count() }).from(searches).where(and(gte(searches.createdAt, since), eq(searches.status, "ok"))),
    db.select({ n: count() }).from(paidRequests).where(gte(paidRequests.createdAt, since)),
    db.select({ n: count() }).from(events).where(and(gte(events.createdAt, since), eq(events.name, "card_maps_click"))),
  ]);
  return { searches: all.n, completed: ok.n, paid: paid.n, mapsClicks: maps.n };
}

function Kpis({ label, data }: { label: string; data: Awaited<ReturnType<typeof kpis>> }) {
  if (!data) return null;
  const items = [
    ["Searches", data.searches],
    ["Completed plans", data.completed],
    ["Paid requests", data.paid],
    ["Maps clicks", data.mapsClicks],
  ] as const;
  return (
    <div>
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{label}</h2>
      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-card border border-line bg-paper p-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="font-serif text-2xl text-red">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

const when = (d: Date) => d.toLocaleString("en-GB", { timeZone: "Europe/Zurich", dateStyle: "short", timeStyle: "short" });

export default async function AdminPage() {
  await requireAdmin();
  const db = getDb();
  if (!db) return <main className="mx-auto max-w-[900px] px-5 py-10">DATABASE_URL is not configured.</main>;

  const now = Date.now();
  const [week, month, paid, recent, variants] = await Promise.all([
    kpis(new Date(now - 7 * DAY_MS)),
    kpis(new Date(now - 30 * DAY_MS)),
    db.select().from(paidRequests).orderBy(desc(paidRequests.createdAt)).limit(LIST_LIMIT),
    db.select().from(searches).orderBy(desc(searches.createdAt)).limit(LIST_LIMIT),
    byVariant(new Date(now - 30 * DAY_MS)),
  ]);

  return (
    <main className="mx-auto max-w-[1100px] space-y-10 px-5 py-8">
      <h1 className="font-serif text-4xl text-red">Team dashboard</h1>
      <div className="space-y-5">
        <Kpis label="Last 7 days" data={week} />
        <Kpis label="Last 30 days" data={month} />
      </div>

      <VariantTable rows={variants} />

      <section>
        <h2 className="font-serif text-2xl text-red">Personal plan requests</h2>
        <div className="mt-3 space-y-3">
          {paid.length === 0 && <p className="text-muted">None yet.</p>}
          {paid.map((r) => (
            <article key={r.id} className="rounded-card border border-line bg-paper p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <b>
                  {r.name} · <a href={`mailto:${r.email}`} className="text-red underline">{r.email}</a>
                </b>
                <form action={updateStatus} className="flex items-center gap-2">
                  <input type="hidden" name="id" value={r.id} />
                  <select name="status" defaultValue={r.status} className="rounded-full border border-line bg-white px-3 py-1" aria-label="Status">
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>{s.replace("_", " ")}</option>
                    ))}
                  </select>
                  <button type="submit" className="rounded-full bg-red px-3 py-1 text-white">Save</button>
                </form>
              </div>
              <p className="mt-1 text-muted">
                {when(r.createdAt)} · visit {r.visitDate ?? "date not given"}
              </p>
              {r.notes && <p className="mt-2 whitespace-pre-wrap">{r.notes}</p>}
              {r.planSnapshot ? <p className="mt-2 text-muted">Plan: {(r.planSnapshot as Plan).title}</p> : null}
            </article>
          ))}
        </div>
      </section>

      <section>
        <h2 className="font-serif text-2xl text-red">Recent searches</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3">When</th>
                <th className="py-2 pr-3">Request</th>
                <th className="py-2 pr-3">Where</th>
                <th className="py-2 pr-3">Result</th>
                <th className="py-2 pr-3">Time</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((s) => (
                <tr key={s.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap py-2 pr-3">{when(s.createdAt)}</td>
                  <td className="py-2 pr-3">
                    {s.parentSearchId && <span className="mr-1 text-xs text-muted">refine:</span>}
                    {s.request}
                  </td>
                  <td className="py-2 pr-3">{s.location}</td>
                  <td className="py-2 pr-3">{s.status === "ok" ? (s.plan as Plan | null)?.title : <span className="text-red">{s.errorCode}</span>}</td>
                  <td className="whitespace-nowrap py-2 pr-3">{(s.durationMs / 1000).toFixed(1)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
