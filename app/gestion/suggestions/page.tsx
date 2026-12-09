import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CATEGORIES, STATUSES } from "@/lib/suggestions";
import { deleteSuggestion, updateSuggestion } from "./actions";

export const metadata: Metadata = { title: "Boîte à idées" };
export const dynamic = "force-dynamic";

type Row = {
  id: string;
  category: keyof typeof CATEGORIES;
  message: string;
  page: string | null;
  status: keyof typeof STATUSES;
  admin_note: string | null;
  created_at: string;
  author: { full_name: string | null; email: string | null } | null;
};

const TONE: Record<keyof typeof STATUSES, string> = {
  nouvelle: "bg-sky-soft text-navy-2",
  etude: "bg-amber-100 text-amber-800",
  faite: "bg-ok-soft text-ok",
  ecartee: "bg-line text-muted",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ statut?: string }> }) {
  await requireAdmin();
  const { statut } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("suggestions")
    .select("id, category, message, page, status, admin_note, created_at, author:profiles!suggestions_user_id_fkey(full_name, email)")
    .order("created_at", { ascending: false });
  const all = (data ?? []) as unknown as Row[];
  const rows = statut && statut in STATUSES ? all.filter((r) => r.status === statut) : all;
  const count = (s: string) => all.filter((r) => r.status === s).length;

  return (
    <>
      <Link href="/gestion" className="text-sm text-muted hover:text-navy-2">
        ← Gestion
      </Link>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-navy-2">💡 Boîte à idées</h1>
      <p className="mb-4 text-sm text-muted">Suggestions envoyées par les membres avec le bouton « Une idée ? ». Chaque membre ne voit que les siennes.</p>

      {error && (
        <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
          La boîte à idées n&apos;est pas encore installée dans la base : exécutez la mise à jour n°49 (supabase/migration-49-suggestions.sql) dans Supabase.
        </p>
      )}

      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="/gestion/suggestions" className={`pill ${!statut ? "bg-navy-2 text-white" : ""}`}>
          Toutes ({all.length})
        </Link>
        {Object.entries(STATUSES).map(([k, label]) => (
          <Link key={k} href={`/gestion/suggestions?statut=${k}`} className={`pill ${statut === k ? "bg-navy-2 text-white" : ""}`}>
            {label} ({count(k)})
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl border border-line bg-white p-6 text-center text-sm text-muted">Aucune suggestion pour le moment.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${TONE[r.status]}`}>{STATUSES[r.status]}</span>
                <span className="font-semibold text-ink">{CATEGORIES[r.category]}</span>
                <span>{r.author?.full_name || r.author?.email || "Membre"}</span>
                <span>
                  {new Date(r.created_at).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" })}
                </span>
                {r.page && <span>depuis {r.page}</span>}
              </div>
              <p className="mt-2 text-sm whitespace-pre-wrap text-ink">{r.message}</p>
              <form action={updateSuggestion} className="mt-3 flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={r.id} />
                <select name="status" defaultValue={r.status} className="field w-auto">
                  {Object.entries(STATUSES).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
                <input name="admin_note" defaultValue={r.admin_note ?? ""} placeholder="Note interne (facultatif)" className="field min-w-0 flex-1" maxLength={1000} />
                <button className="btn-secondary">Enregistrer</button>
              </form>
              <form action={deleteSuggestion} className="mt-1 text-right">
                <input type="hidden" name="id" value={r.id} />
                <button className="text-xs text-muted hover:text-danger">Supprimer</button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
