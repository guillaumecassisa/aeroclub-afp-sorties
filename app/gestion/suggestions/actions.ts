"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireMember } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifySuggestion } from "@/lib/email";
import { CATEGORIES, STATUSES, type SuggestionState } from "@/lib/suggestions";


/** Envoi d'une suggestion depuis le bouton « Une idée ? » */
export async function sendSuggestion(_: SuggestionState, fd: FormData): Promise<SuggestionState> {
  const me = await requireMember();
  const message = String(fd.get("message") ?? "").trim().slice(0, 2000);
  if (message.length < 3) return { error: "Écrivez votre suggestion." };
  const c = String(fd.get("category") ?? "idee");
  const category = (c in CATEGORIES ? c : "idee") as keyof typeof CATEGORIES;
  const page = String(fd.get("page") ?? "").slice(0, 200) || null;

  const supabase = await createClient();
  const { error } = await supabase.from("suggestions").insert({ message, category, page });
  if (error) return { error: "Envoi impossible pour le moment, réessayez plus tard." };
  try {
    await notifySuggestion(me.full_name || me.email, CATEGORIES[category], message, page);
  } catch {
    /* l'email est un plus : la suggestion est enregistrée */
  }
  revalidatePath("/gestion/suggestions");
  return { ok: "Merci ! Votre suggestion a bien été envoyée au bureau." };
}

/** Administrateurs : statut et réponse */
export async function updateSuggestion(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  const s = String(fd.get("status") ?? "");
  if (!id || !(s in STATUSES)) return;
  const note = String(fd.get("admin_note") ?? "").trim().slice(0, 1000) || null;
  const supabase = await createClient();
  await supabase.from("suggestions").update({ status: s, admin_note: note, updated_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/gestion/suggestions");
}

export async function deleteSuggestion(fd: FormData) {
  await requireAdmin();
  const id = String(fd.get("id") ?? "");
  if (!id) return;
  const supabase = await createClient();
  await supabase.from("suggestions").delete().eq("id", id);
  revalidatePath("/gestion/suggestions");
}
