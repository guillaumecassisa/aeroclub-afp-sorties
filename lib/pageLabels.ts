/** Noms lisibles des pages du site, pour les statistiques de fréquentation */
const LABELS: Record<string, string> = {
  "/": "Accueil",
  "/sorties": "Événements",
  "/sorties/:id": "Événements · fiche d'un événement",
  "/sorties/nouvelle": "Événements · proposer",
  "/sorties/:id/modifier": "Événements · modifier",
  "/pedagogie": "Pédagogie",
  "/quiz": "Quiz",
  "/preparer-son-vol": "Préparer son vol",
  "/performances": "Performances",
  "/flotte": "Flotte",
  "/flotte/:id": "Flotte · fiche avion",
  "/flotte/:id/centrage": "Masse et centrage",
  "/centrage": "Masse et centrage",
  "/bar": "Bar",
  "/annuaire": "Annuaire",
  "/bons-plans": "Bons plans / infos terrains",
  "/shareflight": "Shareflight",
  "/carnet": "Carnet de vol",
  "/carnet/import": "Carnet de vol · import Aerogest",
  "/compte": "Mon compte",
  "/gestion": "Gestion",
  "/gestion/suggestions": "Gestion · boîte à idées",
  "/gestion/frequentation": "Gestion · fréquentation",
  "/droits": "Gestion · droits",
  "/stats": "Gestion · statistiques du bar",
  "/journal": "Gestion · journal",
  "/maintenance": "Maintenance",
  "/annonces": "Annonces",
  "/infos-club": "Infos club",
  "/liens": "Liens utiles",
};

export function pageLabel(path: string) {
  if (LABELS[path]) return LABELS[path];
  const parent = Object.keys(LABELS)
    .filter((k) => k !== "/" && path.startsWith(k + "/"))
    .sort((a, b) => b.length - a.length)[0];
  return parent ? `${LABELS[parent]} · ${path.slice(parent.length + 1)}` : path;
}
