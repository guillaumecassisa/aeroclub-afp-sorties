"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { sendSuggestion } from "@/app/gestion/suggestions/actions";
import { CATEGORIES } from "@/lib/suggestions";

/** Bouton flottant « Une idée ? » : petite fenêtre pour envoyer une suggestion d'amélioration au bureau */
export function SuggestionButton() {
  const [open, setOpen] = useState(false);
  const [state, action, busy] = useActionState(sendSuggestion, undefined);
  const path = usePathname();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="print:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed left-4 bottom-4 z-40 flex items-center gap-1.5 rounded-full bg-navy-2 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-navy sm:left-6 sm:bottom-6"
        aria-label="Envoyer une suggestion d'amélioration"
      >
        <span aria-hidden="true">💡</span>
        <span className="hidden sm:inline">Une idée ?</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-3 sm:items-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="suggestion-title"
            className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="suggestion-title" className="text-lg font-bold text-navy-2">
                  💡 Une idée pour l&apos;espace membre ?
                </h2>
                <p className="text-sm text-muted">Une amélioration, une nouvelle fonction, quelque chose qui ne marche pas : dites-le au bureau.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full px-2 text-xl leading-none text-muted hover:text-ink" aria-label="Fermer">
                ×
              </button>
            </div>

            {state?.ok ? (
              <div className="mt-4 space-y-3">
                <p className="rounded-lg bg-ok-soft px-3 py-2 text-sm text-ok">✓ {state.ok}</p>
                <button type="button" className="btn-secondary w-full" onClick={() => setOpen(false)}>
                  Fermer
                </button>
              </div>
            ) : (
              <form ref={formRef} action={action} className="mt-4 space-y-3">
                <input type="hidden" name="page" value={path} />
                <div className="flex flex-wrap gap-2">
                  {Object.entries(CATEGORIES).map(([value, label], i) => (
                    <label key={value} className="cursor-pointer">
                      <input type="radio" name="category" value={value} defaultChecked={i === 0} className="peer sr-only" />
                      <span className="block rounded-full border border-line px-3 py-1 text-xs font-semibold text-ink peer-checked:border-navy-2 peer-checked:bg-navy-2 peer-checked:text-white">
                        {label}
                      </span>
                    </label>
                  ))}
                </div>
                <textarea
                  name="message"
                  required
                  minLength={3}
                  maxLength={2000}
                  rows={5}
                  autoFocus
                  className="field"
                  placeholder="Votre suggestion…"
                />
                {state?.error && <p className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>}
                <button type="submit" className="btn-primary w-full" disabled={busy}>
                  {busy ? "Envoi…" : "Envoyer"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
