"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Regroupe les pages d'un même type : /sorties/3f2a… → /sorties/:id */
export function normalizePath(p: string) {
  return (
    p
      .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, "/:id")
      .replace(/\/\d+(?=\/|$)/g, "/:id")
      .replace(/\/+$/, "") || "/"
  ).slice(0, 120);
}

const send = (data: object) => {
  const body = JSON.stringify(data);
  try {
    if (navigator.sendBeacon?.("/api/frequentation", new Blob([body], { type: "application/json" }))) return;
  } catch {
    /* repli ci-dessous */
  }
  fetch("/api/frequentation", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } }).catch(() => {});
};

/**
 * Suivi de fréquentation : enregistre chaque page ouverte et le temps passé dessus
 * (seulement quand l'onglet est visible, 1 h au plus). Statistiques : Gestion → Fréquentation.
 */
export function PageTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (!pathname || pathname.startsWith("/api") || pathname.startsWith("/auth")) return;
    const id = crypto.randomUUID();
    const path = normalizePath(pathname);
    let visibleMs = 0;
    let since: number | null = document.visibilityState === "visible" ? Date.now() : null;
    const seconds = () => Math.min(3600, Math.round((visibleMs + (since ? Date.now() - since : 0)) / 1000));

    send({ id, path });

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        if (since) visibleMs += Date.now() - since;
        since = null;
        send({ id, path, d: seconds() }); // l'onglet peut être fermé sans autre événement
      } else if (!since) since = Date.now();
    };
    const onHide = () => send({ id, path, d: seconds() });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      send({ id, path, d: seconds() });
    };
  }, [pathname]);

  return null;
}
