"use server";

import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireMember, requireTeacher } from "@/lib/auth";
import { PEDA_BUCKET, PEDA_CATEGORIES, REX_PHASES, REX_STATUS } from "@/lib/pedagogie";
import { notifyRexSubmitted } from "@/lib/email";
import { QUIZ_CATEGORIES } from "@/lib/quiz";

function back(tab: string, key: "ok" | "erreur", msg: string, extra = ""): never {
  revalidatePath("/pedagogie");
  redirect(`/pedagogie?onglet=${tab}${extra}&${key}=${encodeURIComponent(msg)}`);
}

/** Retour sur la même page de la liste des questions (catégorie, recherche, page). */
function quizRet(fd?: FormData): string {
  const ret = String(fd?.get("ret") ?? "");
  return /^(&(cat|page|q)=[\w%.\-+]{0,120}){0,3}$/.test(ret) ? ret : "";
}

const text = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? "").trim().slice(0, max);

// ── Annonces ────────────────────────────────────────────────────────────────

const TAB_KEYS = ["documents", "rex", "formations", "quiz"];
/** Onglet d'où vient l'action (les annonces sont affichées en haut de tous les onglets) */
const tabOf = (fd?: FormData) => {
  const t = String(fd?.get("onglet") ?? "");
  return TAB_KEYS.includes(t) ? t : "documents";
};

export async function createPost(formData: FormData) {
  await requireTeacher();
  const tab = tabOf(formData);
  const title = text(formData, "title", 200);
  const body = text(formData, "body", 5000);
  if (!title || !body) back(tab, "erreur", "Titre et texte obligatoires.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("pedagogy_posts")
    .insert({ title, body, important: formData.get("important") === "on" });
  if (error) back(tab, "erreur", error.message);
  back(tab, "ok", "Annonce publiée.");
}

export async function archivePost(id: string, formData?: FormData) {
  await requireTeacher();
  const tab = tabOf(formData);
  const supabase = await createClient();
  const { error } = await supabase.from("pedagogy_posts").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) back(tab, "erreur", error.message);
  back(tab, "ok", "Annonce retirée.");
}

// ── Documents ───────────────────────────────────────────────────────────────

type NewDoc = { category: string; title: string; path: string; fileName: string; mime: string | null; size: number | null };

/** Enregistre un document déjà envoyé dans le stockage par le navigateur. */
export async function registerPedaDocument(doc: NewDoc): Promise<{ error?: string }> {
  await requireTeacher();
  const category = PEDA_CATEGORIES.some((c) => c.key === doc.category) ? doc.category : "autre";
  const title = (doc.title || doc.fileName).trim().slice(0, 200);
  if (!/^[a-z]+\/[A-Za-z0-9._-]+$/.test(doc.path)) return { error: "Chemin de fichier invalide." };
  const supabase = await createClient();
  const { error } = await supabase.from("pedagogy_documents").insert({
    category,
    title,
    file_path: doc.path,
    file_name: doc.fileName.slice(0, 200),
    mime_type: doc.mime,
    size_bytes: doc.size,
  });
  if (error) {
    await supabase.storage.from(PEDA_BUCKET).remove([doc.path]);
    return { error: error.message };
  }
  revalidatePath("/pedagogie");
  return {};
}

export async function archivePedaDocument(id: string) {
  await requireTeacher();
  const supabase = await createClient();
  const { error } = await supabase
    .from("pedagogy_documents")
    .update({ archived_at: new Date().toISOString() })
    .eq("id", id);
  if (error) back("documents", "erreur", error.message);
  back("documents", "ok", "Document retiré (conservé dans les archives).");
}

/** Renommer un document en ligne (et changer sa rubrique) */
export async function renamePedaDocument(id: string, formData: FormData) {
  await requireTeacher();
  const title = text(formData, "title", 200);
  if (!title) back("documents", "erreur", "Le nom du document ne peut pas être vide.");
  const c = String(formData.get("category") ?? "");
  const patch: Record<string, string> = { title };
  if (PEDA_CATEGORIES.some((x) => x.key === c)) patch.category = c;
  const supabase = await createClient();
  const { error } = await supabase.from("pedagogy_documents").update(patch).eq("id", id);
  if (error) back("documents", "erreur", error.message);
  back("documents", "ok", "Document renommé.");
}

export async function restorePedaDocument(id: string) {
  await requireTeacher();
  const supabase = await createClient();
  const { error } = await supabase.from("pedagogy_documents").update({ archived_at: null }).eq("id", id);
  if (error) back("documents", "erreur", error.message);
  back("documents", "ok", "Document remis en ligne.");
}

// ── Retours d'expérience ────────────────────────────────────────────────────

export async function submitRex(formData: FormData) {
  const me = await requireMember();
  const anonymous = formData.get("anonymous") === "on";
  const phase = String(formData.get("phase") ?? "autre");
  const title = text(formData, "title", 200);
  const description = text(formData, "description", 5000);
  const occurred = String(formData.get("occurred_on") ?? "").trim();
  if (!title || !description) back("rex", "erreur", "Indiquez un titre et décrivez ce qui s'est passé.");
  if (occurred && !/^\d{4}-\d{2}-\d{2}$/.test(occurred)) back("rex", "erreur", "Date invalide.");

  const supabase = await createClient();
  const { error } = await supabase.from("rex_reports").insert({
    anonymous,
    author_id: anonymous ? null : me.id,
    phase: REX_PHASES.some((p) => p.key === phase) ? phase : "autre",
    title,
    description,
    occurred_on: occurred || null,
  });
  if (error) back("rex", "erreur", error.message);

  const { data: reviewers } = await supabase.rpc("rex_reviewers");
  const list = (reviewers ?? []) as { email: string; full_name: string }[];
  after(() => notifyRexSubmitted(list, title, anonymous ? null : me.full_name));
  back(
    "rex",
    "ok",
    anonymous
      ? "Merci ! Votre REX anonyme est transmis au chef pilote et au responsable conformité."
      : "Merci ! Votre REX est transmis au chef pilote et au responsable conformité ; vous suivez son statut ci-dessous.",
  );
}

export async function reviewRex(id: string, formData: FormData) {
  await requireTeacher();
  const status = String(formData.get("status") ?? "");
  if (!REX_STATUS[status]) back("rex", "erreur", "Statut inconnu.");
  const public_summary = text(formData, "public_summary", 5000) || null;
  const lessons = text(formData, "lessons", 5000) || null;
  const supabase = await createClient();
  const { error } = await supabase.from("rex_reports").update({ status, public_summary, lessons }).eq("id", id);
  if (error) back("rex", "erreur", error.message);
  back("rex", "ok", status === "publie" ? "REX publié pour tous les membres." : "REX mis à jour.");
}

// ── Questions du quiz ───────────────────────────────────────────────────────

export async function saveQuizQuestion(id: number | null, formData: FormData) {
  await requireTeacher();
  const v = {
    question: text(formData, "question", 500),
    option_a: text(formData, "option_a", 300),
    option_b: text(formData, "option_b", 300),
    option_c: text(formData, "option_c", 300),
    option_d: text(formData, "option_d", 300),
    correct: String(formData.get("correct") ?? ""),
    explanation: text(formData, "explanation", 1500) || null,
    category: String(formData.get("category") ?? "general"),
    active: formData.get("active") === "on",
  };
  if (!v.question || !v.option_a || !v.option_b || !v.option_c || !v.option_d)
    back("quiz", "erreur", "La question et les quatre réponses sont obligatoires.", quizRet(formData));
  if (!["a", "b", "c", "d"].includes(v.correct)) back("quiz", "erreur", "Indiquez la bonne réponse.", quizRet(formData));
  if (!QUIZ_CATEGORIES[v.category]) v.category = "general";
  const supabase = await createClient();
  const { data, error } = id
    ? await supabase.from("quiz_questions").update(v).eq("id", id).select("id")
    : await supabase.from("quiz_questions").insert(v).select("id");
  if (error) back("quiz", "erreur", error.message, quizRet(formData));
  if (!data?.length) back("quiz", "erreur", "La base n'est pas à jour : exécutez la mise à jour n°33 dans Supabase.", quizRet(formData));
  back("quiz", "ok", id ? "Question enregistrée." : "Question ajoutée au quiz.", quizRet(formData));
}

export async function toggleQuizQuestion(id: number, active: boolean, formData?: FormData) {
  await requireTeacher();
  const supabase = await createClient();
  const { error } = await supabase.from("quiz_questions").update({ active }).eq("id", id);
  if (error) back("quiz", "erreur", error.message, quizRet(formData));
  back("quiz", "ok", active ? "Question remise dans le quiz." : "Question retirée du quiz.", quizRet(formData));
}

/** Suppression définitive, seulement pour une question à laquelle personne n'a encore répondu. */
export async function deleteQuizQuestion(id: number, formData?: FormData) {
  await requireTeacher();
  const supabase = await createClient();
  const { data, error } = await supabase.from("quiz_questions").delete().eq("id", id).select("id");
  if (error?.code === "23503")
    back("quiz", "erreur", "Des membres ont déjà répondu à cette question : utilisez « Retirer du quiz » pour garder leur historique.", quizRet(formData));
  if (error) back("quiz", "erreur", error.message, quizRet(formData));
  if (!data?.length) back("quiz", "erreur", "Suppression impossible : la base n'est pas à jour (mise à jour n°33).", quizRet(formData));
  back("quiz", "ok", "Question supprimée.", quizRet(formData));
}
