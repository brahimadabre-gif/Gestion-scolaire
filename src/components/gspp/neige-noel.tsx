"use client";

// ── Neige de Noël ────────────────────────────────────────────
// Affichée du 20 décembre au 2 janvier inclus, sauf sur l'administration et chez les
// visiteurs qui ont demandé moins d'animations. Le petit flocon en bas à gauche
// l'arrête pour la visite en cours. Le dessin est dans src/lib/neige-noel.ts, chargé
// seulement pendant la période.
import { useEffect, useRef, useState } from "react";
import { periodeDeNoel } from "@/lib/noel-periode";
import { useRoute } from "./router";

const CLE = "gspp-neige-arretee";

export function NeigeNoel() {
  const { path } = useRoute();
  const toile = useRef<HTMLCanvasElement>(null);
  // Faux tant que la page n'est pas montée : évite un écart serveur / navigateur
  const [active, setActive] = useState(false);

  useEffect(() => {
    let arretee = false;
    try { arretee = sessionStorage.getItem(CLE) === "1"; } catch { /* stockage indisponible */ }
    if (arretee || !periodeDeNoel() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Après l'affichage de la page, pour ne pas la ralentir
    const depart = window.setTimeout(() => setActive(true), 800);
    // Page restée ouverte pendant la nuit du 2 au 3 janvier : la neige s'arrête aussi
    const id = window.setInterval(() => { if (!periodeDeNoel()) { setActive(false); window.clearInterval(id); } }, 20_000);
    return () => { window.clearTimeout(depart); window.clearInterval(id); };
  }, []);

  const visible = active && !path.startsWith("/admin");

  useEffect(() => {
    if (!visible) return;
    let fini = false;
    let arreter: (() => void) | undefined;
    import("@/lib/neige-noel").then((m) => { if (!fini && toile.current) arreter = m.lancerNeige(toile.current); }).catch(() => { /* décor seulement : la page marche sans */ });
    return () => { fini = true; arreter?.(); };
  }, [visible]);

  if (!visible) return null;

  const couper = () => {
    setActive(false);
    try { sessionStorage.setItem(CLE, "1"); } catch { /* stockage indisponible */ }
  };

  return (
    <>
      <canvas ref={toile} aria-hidden="true" className="neige-noel pointer-events-none fixed inset-0 z-[45] h-full w-full print:hidden" />
      <button
        type="button"
        onClick={couper}
        aria-label="Arrêter la neige"
        className="neige-stop fixed left-3 z-[46] inline-flex h-9 items-center rounded-full bg-white px-2.5 text-xs font-bold text-slate-700 shadow-[0_4px_16px_rgba(15,23,42,0.2)] hover:bg-orange-50 hover:text-orange-800 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-500 print:hidden"
      >
        <svg width="16" height="16" viewBox="-32 -32 64 64" fill="none" stroke="#3b82c4" strokeWidth="5" strokeLinecap="round" aria-hidden="true">
          <path d="M0-27V27M-23.4-13.5 23.4 13.5M23.4-13.5-23.4 13.5" />
        </svg>
        <span className="neige-stop-texte whitespace-nowrap">Arrêter la neige</span>
      </button>
    </>
  );
}
