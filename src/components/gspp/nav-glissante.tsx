"use client";

// Barre de navigation du haut (maquette N6 « Menus glissants ») :
// - menus déroulants « Le logiciel », « Apprendre », « Aide » ;
// - une pastille orange glisse sous l'entrée survolée et revient sur la page ouverte ;
// - dans chaque panneau, un fond pêche suit l'option survolée ;
// - une petite icône devant chaque entrée.
import { useCallback, useEffect, useRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  House, LayoutGrid, BookOpen, Newspaper, CircleHelp, ChevronDown, Download, Video,
  FileText, Library, Tag, UtensilsCrossed, MessageCircle, Sparkles,
} from "lucide-react";
import { navigate, useRoute } from "./router";
import { PUBLISHED_VIDEOS } from "@/lib/videos";

type Lien = { label: string; desc: string; to: string; icon: LucideIcon };
type Entree = { id: string; label: string; icon: LucideIcon; to?: string; liens?: Lien[] };

const ENTREES: Entree[] = [
  { id: "accueil", label: "Accueil", icon: House, to: "/" },
  {
    id: "logiciel", label: "Le logiciel", icon: LayoutGrid, liens: [
      { label: "Fonctionnalités", desc: "Tout ce que fait le logiciel, du CP1 au CM2", to: "/fonctionnalites", icon: Sparkles },
      { label: "Télécharger", desc: "Windows (Microsoft Store) et Android", to: "/telecharger", icon: Download },
      { label: "Tarifs", desc: "Ordinateur et téléphone, 30 jours d’essai", to: "/tarifs", icon: Tag },
      { label: "Ma Cantine Scolaire", desc: "Le logiciel de la cantine scolaire (BETA 1)", to: "/telecharger?logiciel=cantine", icon: UtensilsCrossed },
    ],
  },
  {
    id: "apprendre", label: "Apprendre", icon: BookOpen, liens: [
      { label: "Vidéos de formation", desc: `${PUBLISHED_VIDEOS.length} vidéos pas à pas`, to: "/videos", icon: Video },
      { label: "Tutoriel", desc: "Les étapes, de l’inscription aux bulletins", to: "/tutoriel", icon: BookOpen },
      { label: "Documents", desc: "Modèles et documents du logiciel", to: "/documents", icon: FileText },
      { label: "Bibliothèque", desc: "Guides et fichiers à télécharger", to: "/bibliotheque", icon: Library },
    ],
  },
  { id: "actualites", label: "Actualités", icon: Newspaper, to: "/actualites" },
  {
    id: "aide", label: "Aide", icon: CircleHelp, liens: [
      { label: "FAQ", desc: "Les questions les plus posées", to: "/faq", icon: CircleHelp },
      { label: "Contact", desc: "Écrire ou appeler le support", to: "/support", icon: MessageCircle },
    ],
  },
];

const chemin = (to: string) => to.split("?")[0];

function entreeDe(path: string): string | null {
  for (const e of ENTREES) {
    if (e.to && chemin(e.to) === path) return e.id;
    if (e.liens?.some((l) => chemin(l.to) === path)) return e.id;
  }
  return null;
}

export function NavGlissante() {
  const route = useRoute();
  const active = entreeDe(route.path);
  const [survol, setSurvol] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const nav = useRef<HTMLElement>(null);
  const pastille = useRef<HTMLSpanElement>(null);
  const entrees = useRef<Record<string, HTMLElement | null>>({});
  const fermeture = useRef<number | undefined>(undefined);

  // Place la pastille sous une entrée (ou la cache s'il n'y en a pas)
  const placer = useCallback((id: string | null) => {
    const p = pastille.current;
    const n = nav.current;
    const el = id ? entrees.current[id] : null;
    if (!p || !n) return;
    if (!el) { p.style.opacity = "0"; return; }
    // Position mesurée par rapport à la barre (les boutons des menus sont dans un bloc à part)
    const x = el.getBoundingClientRect().left - n.getBoundingClientRect().left - n.clientLeft;
    p.style.opacity = "1";
    p.style.width = `${el.offsetWidth}px`;
    p.style.transform = `translateX(${x}px)`;
  }, []);

  const cible = survol ?? active;
  const cibleRef = useRef(cible);
  useEffect(() => {
    cibleRef.current = cible;
    placer(cible);
  }, [placer, cible]);

  // La largeur des entrées change avec l'écran (icônes masquées) et au chargement des polices
  useEffect(() => {
    const n = nav.current;
    if (!n) return;
    const replacer = () => placer(cibleRef.current);
    const obs = new ResizeObserver(replacer);
    obs.observe(n);
    document.fonts?.ready.then(replacer);
    return () => obs.disconnect();
  }, [placer]);

  // Échap ferme le panneau ouvert
  useEffect(() => {
    if (!ouvert) return;
    const surTouche = (e: KeyboardEvent) => { if (e.key === "Escape") { setOuvert(null); setSurvol(null); } };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [ouvert]);

  const entrer = (e: Entree) => {
    window.clearTimeout(fermeture.current);
    setSurvol(e.id);
    setOuvert(e.liens ? e.id : null);
  };
  const quitter = () => {
    window.clearTimeout(fermeture.current);
    fermeture.current = window.setTimeout(() => { setSurvol(null); setOuvert(null); }, 120);
  };
  const aller = (ev: React.MouseEvent, to: string) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    setOuvert(null);
    setSurvol(null);
    navigate(to);
  };

  const enBlanc = (id: string) => (survol ?? active) === id;

  return (
    <nav
      ref={nav}
      aria-label="Navigation principale"
      onMouseLeave={quitter}
      onMouseEnter={() => window.clearTimeout(fermeture.current)}
      className="relative mx-auto hidden items-center gap-0.5 rounded-full border border-border/80 bg-secondary/70 p-[5px] lg:flex"
    >
      <span
        ref={pastille}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-[5px] h-[calc(100%-10px)] rounded-full bg-gradient-to-br from-orange-600 to-orange-700 opacity-0 shadow-[0_6px_14px_-8px_rgba(194,65,12,0.9)] transition-[transform,width,opacity] duration-300 ease-[cubic-bezier(.3,.8,.3,1)] motion-reduce:transition-none"
      />
      {ENTREES.map((e) => {
        const Icone = e.icon;
        const blanc = enBlanc(e.id);
        const classe = `relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-[13.5px] font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-orange-500 xl:px-3.5 ${
          blanc ? "text-white" : "text-muted-foreground hover:text-foreground"
        }`;
        const icone = <Icone className={`hidden h-4 w-4 shrink-0 transition-colors xl:block ${blanc ? "text-white" : "text-muted-foreground/70"}`} aria-hidden="true" />;

        if (!e.liens) {
          return (
            <a
              key={e.id}
              ref={(el) => { entrees.current[e.id] = el; }}
              href={e.to}
              onClick={(ev) => aller(ev, e.to!)}
              onMouseEnter={() => entrer(e)}
              onFocus={() => entrer(e)}
              aria-current={active === e.id ? "page" : undefined}
              className={classe}
            >
              {icone}
              {e.label}
            </a>
          );
        }

        const estOuvert = ouvert === e.id;
        return (
          <div key={e.id} className="relative" onMouseEnter={() => entrer(e)}>
            <button
              ref={(el) => { entrees.current[e.id] = el; }}
              type="button"
              aria-expanded={estOuvert}
              aria-controls={`menu-${e.id}`}
              onClick={() => { setSurvol(e.id); setOuvert(estOuvert ? null : e.id); }}
              onFocus={() => setSurvol(e.id)}
              className={classe}
            >
              {icone}
              {e.label}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${estOuvert ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
            {/* Zone invisible qui relie le bouton au panneau (la souris ne « tombe » pas entre les deux) */}
            {estOuvert && <span className="absolute inset-x-0 top-full h-3" aria-hidden="true" />}
            <Panneau id={`menu-${e.id}`} ouvert={estOuvert} liens={e.liens} path={route.path} aller={aller} />
          </div>
        );
      })}
    </nav>
  );
}

function Panneau({
  id, ouvert, liens, path, aller,
}: {
  id: string;
  ouvert: boolean;
  liens: Lien[];
  path: string;
  aller: (ev: React.MouseEvent, to: string) => void;
}) {
  const surligne = useRef<HTMLSpanElement>(null);
  const [survol, setSurvol] = useState<number | null>(null);

  const suivre = (el: HTMLElement, i: number) => {
    setSurvol(i);
    const s = surligne.current;
    if (!s) return;
    s.style.opacity = "1";
    s.style.height = `${el.offsetHeight}px`;
    s.style.transform = `translateY(${el.offsetTop - 8}px)`;
  };
  const lacher = () => {
    setSurvol(null);
    if (surligne.current) surligne.current.style.opacity = "0";
  };

  return (
    <div
      id={id}
      onMouseLeave={lacher}
      className={`absolute left-1/2 top-[calc(100%+12px)] z-20 w-[350px] rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-[0_24px_48px_-20px_rgba(12,23,22,0.3)] transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
        ouvert ? "visible -translate-x-1/2 translate-y-0 opacity-100" : "invisible -translate-x-1/2 translate-y-1.5 opacity-0"
      }`}
    >
      <span
        ref={surligne}
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-2 top-2 rounded-xl bg-orange-500/10 opacity-0 transition-[transform,height,opacity] duration-250 ease-[cubic-bezier(.3,.8,.3,1)] motion-reduce:transition-none"
      />
      {liens.map((l, i) => {
        const Icone = l.icon;
        const vif = survol === i;
        const ici = chemin(l.to) === path && !l.to.includes("?");
        return (
          <a
            key={l.to}
            href={l.to}
            tabIndex={ouvert ? 0 : -1}
            onClick={(ev) => aller(ev, l.to)}
            onMouseEnter={(ev) => suivre(ev.currentTarget, i)}
            onFocus={(ev) => suivre(ev.currentTarget, i)}
            aria-current={ici ? "page" : undefined}
            className="relative z-10 flex items-start gap-3 rounded-xl px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <span
              className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] transition-colors duration-200 ${
                vif ? "bg-gradient-to-br from-orange-600 to-orange-700 text-white" : "bg-orange-500/10 text-orange-700 dark:text-orange-400"
              }`}
            >
              <Icone className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className={`block text-sm font-semibold ${ici ? "text-orange-700 dark:text-orange-400" : ""}`}>{l.label}</span>
              <span className="mt-0.5 block text-[12.5px] leading-snug text-muted-foreground">{l.desc}</span>
            </span>
          </a>
        );
      })}
    </div>
  );
}
