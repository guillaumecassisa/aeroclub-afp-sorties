import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth";
import { AuthCard } from "@/components/AuthCard";

export default async function Page() {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/connexion");
  if (profile.role !== "pending") redirect("/");
  // Membre désactivé par un administrateur (cotisation non à jour…)
  if (profile.deactivated_at) {
    return (
      <AuthCard title="Inscription en cours de validation">
        <p className="text-center text-2xl mb-4">✈️</p>
        <p className="text-sm leading-relaxed text-ink text-center">
          Bonjour {profile.full_name?.split(" ")[0] || ""} !
        </p>
        <p className="mt-3 text-sm leading-relaxed text-muted text-center">
          Ton accès à l&apos;espace membre est en attente de validation par le bureau, par exemple pour le renouvellement de ta
          cotisation.
        </p>
        <p className="mt-4 text-xs text-muted text-center">
          Rapproche-toi d&apos;un membre du bureau : dès que c&apos;est réglé, un administrateur réactive ton compte et tu retrouves
          tout le site (ton carnet de vol et tes données sont conservés).
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard title="Inscription en cours de validation">
      <p className="text-center text-2xl mb-4">✈️</p>
      <p className="text-sm leading-relaxed text-ink text-center">
        Bienvenue {profile.full_name?.split(" ")[0] || "à toi"} !
      </p>
      <p className="mt-3 text-sm leading-relaxed text-muted text-center">
        Ton compte est bien créé et en attente de validation. Reviens dans quelques tours de piste&nbsp;😉
      </p>
      <p className="mt-4 text-xs text-muted text-center">
        Un administrateur du club va valider ton inscription. Tu recevras un accès complet au site dès que c&apos;est fait.
      </p>
    </AuthCard>
  );
}
