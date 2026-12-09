/** Boîte à idées : catégories et statuts des suggestions */
export const CATEGORIES = { idee: "Idée d'amélioration", bug: "Quelque chose ne marche pas", autre: "Autre" } as const;
export const STATUSES = { nouvelle: "Nouvelle", etude: "À l'étude", faite: "Réalisée", ecartee: "Écartée" } as const;
export type SuggestionState = { ok?: string; error?: string } | undefined;
