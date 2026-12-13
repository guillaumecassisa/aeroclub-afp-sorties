import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { pageLabel } from "@/lib/pageLabels";

export const metadata: Metadata = { title: "Fréquentation du site" };
export const dynamic = "force-dynamic";

type Stat = { path: string; views: number; visitors: number; avg_duration_s: number; total_duration_s: number };
type Day = { day: string; views: number; visitors: number };

const PERIODS = [
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "3 mois" },
  { days: 365, label: "12 mois" },
];

/** 95 s → « 1 min 35 s » */
function dur(s: number) {
  if (!s) return "—";
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${String(s % 60).padStart(2, "0")} s`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  await requireAdmin();
  const { periode } = await searchParams;
  const days = PERIODS.find((p) => String(p.days) === periode)?.days ?? 30;
  const supabase = await createClient();
  const [{ data, error }, { data: daily }] = await Promise.all([
    supabase.rpc("page_stats", { p_days: days }),
    supabase.rpc("page_stats_daily", { p_days: days }),
  ]);
  const rows = ((data ?? []) as Stat[]).map((r) => ({ ...r, views: Number(r.views), visitors: Number(r.visitors), total_duration_s: Number(r.total_duration_s) }));
  const perDay = ((daily ?? []) as Day[]).map((d) => ({ ...d, views: Number(d.views), visitors: Number(d.visitors) }));

  const totalViews = rows.reduce((a, r) => a + r.views, 0);
  const totalTime = rows.reduce((a, r) => a + r.total_duration_s, 0);
  const timedViews = rows.reduce((a, r) => a + (r.avg_duration_s ? r.total_duration_s / r.avg_duration_s : 0), 0);
  const avgTime = timedViews ? Math.round(totalTime / timedViews) : 0;
  const maxVisitorsDay = Math.max(0, ...perDay.map((d) => d.visitors));
  const avgVisitorsDay = perDay.length ? Math.round((perDay.reduce((a, d) => a + d.visitors, 0) / perDay.length) * 10) / 10 : 0;
  const maxViews = Math.max(1, ...rows.map((r) => r.views));
  const maxDayViews = Math.max(1, ...perDay.map((d) => d.views));

  return (
    <>
      <Link href="/gestion" className="text-sm text-muted hover:text-navy-2">
        ← Gestion
      </Link>
      <div className="mt-1 mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-2">📈 Fréquentation du site</h1>
          <p className="text-sm text-muted">
            Pages les plus visitées par les membres connectés et temps passé dessus (onglet visible uniquement). Totaux seulement :
            aucun détail par membre.
          </p>
        </div>
        <nav className="flex flex-wrap gap-2 text-sm" aria-label="Période">
          {PERIODS.map((p) => (
            <Link key={p.days} href={`/gestion/frequentation?periode=${p.days}`} className={`pill ${p.days === days ? "bg-navy-2 text-white" : ""}`}>
              {p.label}
            </Link>
          ))}
        </nav>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          Le suivi de fréquentation n&apos;est pas encore installé dans la base : exécutez la mise à jour n°52
          (supabase/migration-52-frequentation.sql) dans Supabase.
        </p>
      )}

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Pages vues", value: totalViews.toLocaleString("fr-FR") },
          { label: "Membres connectés / jour", value: `${avgVisitorsDay.toLocaleString("fr-FR")} en moyenne`, sub: `record : ${maxVisitorsDay}` },
          { label: "Temps moyen par page", value: dur(avgTime) },
          { label: "Temps total passé sur le site", value: dur(totalTime) },
        ].map((c) => (
          <div key={c.label} className="card p-4">
            <p className="text-[11px] font-bold tracking-wide text-muted uppercase">{c.label}</p>
            <p className="mt-1 text-xl font-bold text-navy-2">{c.value}</p>
            {c.sub && <p className="text-xs text-muted">{c.sub}</p>}
          </div>
        ))}
      </div>

      {perDay.length > 1 && (
        <section className="card mb-4 p-4">
          <h2 className="mb-2 text-sm font-bold text-navy-2">Pages vues par jour</h2>
          <div className="flex h-28 items-end gap-[2px]" role="img" aria-label="Pages vues par jour">
            {perDay.map((d) => (
              <div
                key={d.day}
                title={`${new Date(d.day + "T12:00:00Z").toLocaleDateString("fr-FR", { timeZone: "UTC" })} : ${d.views} pages vues, ${d.visitors} membre${d.visitors > 1 ? "s" : ""}`}
                className="min-w-[3px] flex-1 rounded-t bg-navy-2/80 hover:bg-navy-2"
                style={{ height: `${Math.max(3, (d.views / maxDayViews) * 100)}%` }}
              />
            ))}
          </div>
        </section>
      )}

      <section className="card overflow-hidden">
        <h2 className="px-4 pt-4 text-sm font-bold text-navy-2">Pages les plus visitées</h2>
        {rows.length === 0 ? (
          <p className="p-4 text-sm text-muted">Pas encore de visites enregistrées sur cette période.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="mt-2 w-full min-w-[560px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-muted">
                  <th className="px-4 py-2 font-semibold">Page</th>
                  <th className="px-2 py-2 font-semibold">Vues</th>
                  <th className="px-2 py-2 text-right font-semibold">Membres</th>
                  <th className="px-4 py-2 text-right font-semibold">Temps moyen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {rows.map((r) => (
                  <tr key={r.path}>
                    <td className="px-4 py-2">
                      <span className="font-semibold text-ink">{pageLabel(r.path)}</span>
                      <span className="ml-2 text-xs text-muted">{r.path}</span>
                    </td>
                    <td className="w-1/3 px-2 py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 rounded-full bg-navy-2/80" style={{ width: `${(r.views / maxViews) * 100}%` }} />
                        <span className="tabular-nums">{r.views}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{r.visitors}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{dur(r.avg_duration_s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="mt-2 text-xs text-muted">Les visites de plus de 13 mois sont effacées automatiquement.</p>
    </>
  );
}
