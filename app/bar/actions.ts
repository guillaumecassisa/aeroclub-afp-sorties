"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { parseEuros } from "@/lib/money";
import type { FormState } from "@/lib/types";
import { isTreasurer, requireMember, requireTreasurer } from "@/lib/auth";

function back(path: string, key: "ok" | "erreur", msg: string): never {
  // uniquement une page du site (jamais une adresse extérieure)
  if (!path.startsWith("/") || path.startsWith("//")) path = "/bar";
  revalidatePath("/bar");
  revalidatePath("/bar/tresorerie");
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}${key}=${encodeURIComponent(msg)}`);
}

export async function addConsumption(productId: string, productName: string, formData: FormData) {
  await requireMember();
  const quantity = Math.max(1, Math.min(20, Number(formData.get("quantity") ?? 1) || 1));
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_consumption", { p_product: productId, p_quantity: quantity });
  if (error) back("/bar", "erreur", error.message);
  back("/bar", "ok", `${quantity} × ${productName} ajouté${quantity > 1 ? "s" : ""} à ton ardoise. Santé !`);
}

export async function cancelConsumption(id: string, returnTo: string) {
  await requireMember();
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_consumption", { p_id: id });
  if (error) back(returnTo, "erreur", error.message);
  back(returnTo, "ok", "Consommation annulée.");
}

// ---- Trésorier -------------------------------------------------------------

/** Retour vers un onglet de la trésorerie (adresse contrôlée). */
function tresoBack(fd: FormData | undefined, fallback: string) {
  const ret = String(fd?.get("ret") ?? "");
  return /^\/bar\/tresorerie\?onglet=[a-z]+(&mois=\d{4}-\d{2})?$/.test(ret) ? ret : fallback;
}

export async function setPaid(userId: string, month: string, paid: boolean, formData?: FormData) {
  await requireTreasurer();
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_bar_paid", { p_user: userId, p_month: `${month}-01`, p_paid: paid });
  const path = tresoBack(formData, `/bar/tresorerie?onglet=ardoises&mois=${month}`);
  if (error) back(path, "erreur", error.message);
  revalidatePath("/bar/tresorerie");
  redirect(path);
}

/** Retirer un produit de la carte, ou l'y remettre (l'historique des consommations est conservé). */
export async function toggleProduct(id: string, active: boolean) {
  await requireTreasurer();
  const supabase = await createClient();
  const { data, error } = await supabase.from("bar_products").update({ active }).eq("id", id).select("name").maybeSingle();
  const path = "/bar/tresorerie?onglet=carte";
  if (error) back(path, "erreur", error.message);
  back(path, "ok", `${data?.name ?? "Produit"} ${active ? "remis à la carte" : "retiré de la carte"}.`);
}

export async function saveProduct(id: string, _: FormState, formData: FormData): Promise<FormState> {
  if (!isTreasurer(await requireMember())) return { error: "Réservé au trésorier et aux administrateurs." };
  const name = String(formData.get("name") ?? "").trim();
  const price = parseEuros(String(formData.get("price") ?? ""));
  // « En vente » n'est modifié que s'il fait partie du formulaire (sinon : Retirer / Remettre)
  const active = formData.has("active_field") ? formData.get("active") === "on" : undefined;
  const category = formData.get("category") === "snacks" ? "snacks" : "boissons";
  if (!name) return { error: "Nom obligatoire." };
  if (price === null) return { error: "Prix invalide." };
  const supabase = await createClient();
  const alcoholic = category === "boissons" && formData.get("alcoholic") === "on";
  const { error } = await supabase
    .from("bar_products")
    .update({ name, price_cents: price, category, alcoholic, ...(active === undefined ? {} : { active }) })
    .eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/bar");
  revalidatePath("/bar/tresorerie");
  return { ok: "Enregistré." };
}

export async function addProduct(_: FormState, formData: FormData): Promise<FormState> {
  if (!isTreasurer(await requireMember())) return { error: "Réservé au trésorier et aux administrateurs." };
  const name = String(formData.get("name") ?? "").trim();
  const price = parseEuros(String(formData.get("price") ?? ""));
  const category = formData.get("category") === "snacks" ? "snacks" : "boissons";
  if (!name) return { error: "Nom obligatoire." };
  if (price === null) return { error: "Prix invalide (ex. 2,50)." };
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("bar_products")
    .select("position")
    .order("position", { ascending: false })
    .limit(1);
  const position = ((last?.[0]?.position as number | undefined) ?? 0) + 1;
  const alcoholic = category === "boissons" && formData.get("alcoholic") === "on";
  const { error } = await supabase.from("bar_products").insert({ name, price_cents: price, position, category, alcoholic });
  if (error) return { error: error.message };
  revalidatePath("/bar");
  revalidatePath("/bar/tresorerie");
  return { ok: `${name} ajouté à la carte.` };
}

/** Stock d'un article : réapprovisionner (+n), corriger après inventaire (= n) ou ne plus suivre */
export async function setStock(id: string, mode: "ajout" | "inventaire" | "aucun", formData: FormData) {
  await requireTreasurer();
  const qty = Math.round(Number(String(formData.get("qty") ?? "0").replace(",", ".")) || 0);
  const path = "/bar/tresorerie?onglet=stock";
  if (mode !== "aucun" && (qty < 0 || (mode === "ajout" && qty < 1))) back(path, "erreur", "Quantité invalide.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("bar_set_stock", { p_product: id, p_mode: mode, p_qty: qty });
  revalidatePath("/bar");
  revalidatePath("/bar/tresorerie");
  if (error) {
    const msg = /bar_set_stock|schema cache/i.test(error.message)
      ? "Le stock n'est pas encore installé dans la base : exécute la mise à jour n°54 dans Supabase."
      : error.message;
    back(path, "erreur", msg);
  }
  back(path, "ok", mode === "ajout" ? `Stock réapprovisionné (+${qty}).` : mode === "inventaire" ? `Stock corrigé : ${qty}.` : "Stock non suivi.");
}
