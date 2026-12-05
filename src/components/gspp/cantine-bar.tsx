"use client";

// ── Fil d'infos « Ma Cantine Scolaire » (maquette 3) ─────────
// Collé en bas de l'écran (à la place de l'ancienne barre de promotion) : bandeau
// sombre avec une pastille INFO, de courtes informations qui défilent et un lien
// vers le téléchargement. La croix le masque pour la visite en cours (sessionStorage).
import { useEffect, useState } from "react";
import { Link, useRoute } from "./router";
import { UtensilsCrossed, CheckCircle2, Wallet, Wheat, Printer, MonitorSmartphone, X } from "lucide-react";

const KEY = "gspp-fil-cantine-masque";

const INFOS = [
  { icone: UtensilsCrossed, texte: "Ma Cantine Scolaire", badge: "BETA 1", gras: true },
  { icone: CheckCircle2, texte: "Rationnaires du jour en un clic" },
  { icone: Wallet, texte: "Encaissement de la CFC" },
  { icone: Wheat, texte: "Vivres et fiche de tas" },
  { icone: Printer, texte: "Registres en PDF" },
  { icone: MonitorSmartphone, texte: "Windows (Microsoft Store) et Android · sans Internet" },
];

export function CantineBar() {
  const { path } = useRoute();
  // null tant que la page n'est pas montée : évite un écart serveur / navigateur
  const [fermee, setFermee] = useState<boolean | null>(null);

  useEffect(() => {
    let masque = false;
    try { masque = sessionStorage.getItem(KEY) === "1"; } catch { /* stockage indisponible */ }
    setFermee(masque);
  }, []);

  const visible = fermee === false && !path.startsWith("/admin");

  // Réserve la place de la barre en bas de page pour ne rien cacher du pied de page
  useEffect(() => {
    document.body.classList.toggle("avec-offre-bar", visible);
    return () => document.body.classList.remove("avec-offre-bar");
  }, [visible]);

  if (!visible) return null;

  const fermer = () => {
    setFermee(true);
    try { sessionStorage.setItem(KEY, "1"); } catch { /* stockage indisponible */ }
  };

  return (
    <div
      role="region"
      aria-label="Nouveau : Ma Cantine Scolaire"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-black/40 bg-[#1f1a17] text-white shadow-[0_-6px_20px_rgba(0,0,0,0.25)]"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 py-2 pl-3 pr-10 sm:gap-3 sm:pl-4 sm:pr-12">
        <span className="shrink-0 rounded-md bg-red-600 px-2 py-0.5 text-[11px] font-extrabold tracking-wider">INFO</span>
        <div className="offre-defile min-w-0 flex-1 text-[13px] font-semibold sm:text-sm">
          <span>
            {INFOS.map(({ icone: Icone, texte, badge, gras }, i) => (
              <span key={i} className="mr-9 inline-flex items-center gap-2 align-middle">
                <Icone className="h-4 w-4 shrink-0 text-orange-400" aria-hidden="true" />
                {gras ? <b>{texte}</b> : texte}
                {badge && <span className="rounded-md bg-white/15 px-1.5 py-px text-xs">{badge}</span>}
              </span>
            ))}
          </span>
        </div>
        <Link
          to="/telecharger?logiciel=cantine"
          className="shrink-0 whitespace-nowrap rounded-full bg-orange-600 px-3 py-1.5 text-xs font-bold hover:bg-orange-700 sm:px-4 sm:text-sm"
        >
          Ma Cantine →
        </Link>
      </div>
      <button
        type="button"
        onClick={fermer}
        aria-label="Masquer l'information"
        className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 hover:bg-white/15 sm:right-2"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
