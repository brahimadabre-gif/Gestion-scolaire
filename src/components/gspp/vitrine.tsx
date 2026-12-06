"use client";

// ── Vitrine de l'accueil (maquette P2 « Wi-Fi en vitrine ») ──
// Démo de synchronisation Wi-Fi téléphone ⇄ ordinateur, parcours de l'année
// et galerie des écrans. Captures : PC 2.3.35 et Android 2.3.36, école FICTIVE.
import { useCallback, useEffect, useRef, useState } from "react";
import { Wifi, ArrowLeftRight, Camera, Check, X, ChevronLeft, ChevronRight } from "lucide-react";

const DOSSIER = "/presentation/v2";

export const ECRANS = [
  { titre: "Tableau de bord", texte: "Effectifs, taux de réussite, moyennes et présence du jour, dès l’ouverture." },
  { titre: "Gestion des élèves", texte: "Fiches avec photo, matricules, filles et garçons, nouveaux et redoublants." },
  { titre: "Saisie des notes", texte: "Élève par élève, matière par matière : moyennes calculées pendant la saisie." },
  { titre: "Classement", texte: "Rangs, moyennes de classe, premier et dernier : le classement se fait tout seul." },
  { titre: "Bulletins", texte: "Bulletins officiels avec en-tête du ministère, photo, rangs et signature du directeur." },
  { titre: "Carte scolaire", texte: "Cartes scolaires avec photo, QR code et matricule, et les certificats de l’école." },
  { titre: "Registre d’appel", texte: "L’appel du matin et de l’après-midi, avec « Tous présents » en un geste." },
  { titre: "Assiduité", texte: "Absences, taux de fréquentation et élèves non réguliers, mois par mois." },
  { titre: "Liste de classe", texte: "La liste de chaque classe, avec filles, garçons, redoublants et contacts." },
  { titre: "Sécurité et synchronisation", texte: "Écran verrouillé sur l’ordinateur ; échange de fichiers protégés avec les téléphones." },
] as const;

const imgPc = (i: number) => `${DOSSIER}/pc-${String(i + 1).padStart(2, "0")}.webp`;
const imgTel = (i: number) => `${DOSSIER}/tel-${String(i + 1).padStart(2, "0")}.webp`;

type Envoi = { tel: number; pc: number; sens: "pc" | "tel"; msg: string };

const BOUTONS: (Envoi & { label: string })[] = [
  { label: "Envoyer l’appel du jour", tel: 6, pc: 6, sens: "pc", msg: "Appel du jour reçu sur l’ordinateur" },
  { label: "Envoyer les notes", tel: 2, pc: 2, sens: "pc", msg: "Notes de la composition reçues" },
  { label: "Préparer les bulletins", tel: 4, pc: 4, sens: "pc", msg: "Bulletins prêts à imprimer" },
  { label: "Envoyer les élèves au téléphone", tel: 1, pc: 1, sens: "tel", msg: "Élèves et photos reçus sur le téléphone" },
];

const ETAPES = [
  { quand: "Rentrée", titre: "Inscrire les élèves", texte: "La direction inscrit les élèves avec leur photo, puis envoie la liste de chaque classe au téléphone de l’enseignant.", pc: 1, tel: 1 },
  { quand: "Rentrée", titre: "Imprimer les cartes scolaires", texte: "Cartes avec photo, QR code et matricule, recto-verso ; certificats de scolarité et de fréquentation en un clic.", pc: 5, tel: 5 },
  { quand: "Chaque jour", titre: "Avoir sa liste de classe", texte: "Filles, garçons, redoublants et contacts des parents, toujours à jour dans la poche de l’enseignant.", pc: 8, tel: 8 },
  { quand: "Chaque matin", titre: "Faire l’appel en classe", texte: "L’enseignant coche présents et absents sur son téléphone ; le registre d’appel de la direction se remplit tout seul.", pc: 6, tel: 6 },
  { quand: "Fin du mois", titre: "Suivre l’assiduité", texte: "Absences, taux de fréquentation et élèves non réguliers sont calculés à partir des appels.", pc: 7, tel: 7 },
  { quand: "Compositions", titre: "Saisir les notes", texte: "Les notes saisies sur le téléphone arrivent sur l’ordinateur : moyennes calculées aussitôt.", pc: 2, tel: 2 },
  { quand: "Résultats", titre: "Classer les élèves", texte: "Rangs, admis, premier et dernier de la classe : le classement se fait tout seul.", pc: 3, tel: 3 },
  { quand: "Fin de trimestre", titre: "Imprimer les bulletins", texte: "Toute la classe en un clic, avec l’en-tête du ministère, la photo, les rangs et la signature du directeur.", pc: 4, tel: 4 },
];

function useMouvementReduit() {
  const [reduit, setReduit] = useState(false);
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const maj = () => setReduit(m.matches);
    maj(); m.addEventListener("change", maj);
    return () => m.removeEventListener("change", maj);
  }, []);
  return reduit;
}

/** Écrans empilés : seul l'écran `actif` est visible, en fondu enchaîné. */
function Pile({ actif, appareil, alt }: { actif: number; appareil: "pc" | "tel"; alt?: (i: number) => string }) {
  // Les écrans ne sont chargés qu'une fois montrés (mise à jour pendant le rendu, sans effet).
  const [vus, setVus] = useState<Set<number>>(() => new Set([actif]));
  if (!vus.has(actif)) setVus(new Set(vus).add(actif));
  return (
    <div className="vt-pile">
      {ECRANS.map((e, i) =>
        vus.has(i) ? (
          <img
            key={i}
            src={appareil === "pc" ? imgPc(i) : imgTel(i)}
            alt={i === actif ? (alt ? alt(i) : `${e.titre} sur ${appareil === "pc" ? "ordinateur" : "téléphone Android"}`) : ""}
            aria-hidden={i !== actif}
            width={appareil === "pc" ? 1500 : 560}
            height={appareil === "pc" ? 836 : 1160}
            className={`vt-ecran ${appareil === "pc" ? "vt-portable" : "vt-telephone"} ${i === actif ? "vt-on" : ""}`}
            decoding="async"
          />
        ) : null,
      )}
    </div>
  );
}

// ── Démo Wi-Fi ───────────────────────────────────────────────
export function DemoWifi({ auto = 0 }: { auto?: number }) {
  const reduit = useMouvementReduit();
  const [tel, setTel] = useState(0);
  const [pc, setPc] = useState(0);
  const [actif, setActif] = useState(-1);
  const [etat, setEtat] = useState("Le téléphone et l’ordinateur sont connectés.");
  const [toast, setToast] = useState<string | null>(null);
  const [flash, setFlash] = useState<"pc" | "tel" | null>(null);
  const [paquet, setPaquet] = useState<"pc" | "tel" | null>(null);
  const occupe = useRef(false);
  const manuel = useRef(false);
  const boite = useRef<HTMLDivElement>(null);
  const minuteurs = useRef<number[]>([]);

  const plus_tard = (fn: () => void, ms: number) => { minuteurs.current.push(window.setTimeout(fn, ms)); };
  useEffect(() => () => minuteurs.current.forEach(clearTimeout), []);

  const envoyer = useCallback((o: Envoi) => {
    if (occupe.current) return;
    occupe.current = true;
    const versPc = o.sens === "pc";
    if (versPc) setTel(o.tel); else setPc(o.pc);
    setToast(null);
    setEtat(versPc ? "Envoi du téléphone vers l’ordinateur…" : "Envoi de l’ordinateur vers le téléphone…");
    const voyage = reduit ? 0 : 1150;
    plus_tard(() => { if (!reduit) setPaquet(o.sens); }, reduit ? 0 : 400);
    plus_tard(() => {
      setPaquet(null);
      if (versPc) setPc(o.pc); else setTel(o.tel);
      setFlash(o.sens); setToast(o.msg); setEtat(`${o.msg}.`);
      plus_tard(() => setFlash(null), 900);
      plus_tard(() => setToast(null), 2400);
      plus_tard(() => { occupe.current = false; }, 500);
    }, (reduit ? 0 : 400) + voyage);
  }, [reduit]);

  // Démonstration automatique tant que le visiteur n'a rien touché et que la démo est visible.
  useEffect(() => {
    if (!auto || reduit || !boite.current) return;
    let k = 0, id = 0, visible = false;
    const suivant = () => {
      if (manuel.current || !visible) return;
      const b = BOUTONS[k % BOUTONS.length]; setActif(k % BOUTONS.length); k++;
      envoyer(b);
      id = window.setTimeout(suivant, auto);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting; clearTimeout(id);
      if (visible) id = window.setTimeout(suivant, 900);
    }, { threshold: 0.4 });
    io.observe(boite.current);
    return () => { io.disconnect(); clearTimeout(id); };
  }, [auto, reduit, envoyer]);

  return (
    <div ref={boite} className="vt-sync">
      <div className="vt-sync-zone">
        <div className={`vt-tel-zone ${flash === "tel" ? "vt-flash" : ""}`}>
          <Pile actif={tel} appareil="tel" />
        </div>
        <div className="vt-lien" aria-hidden="true">
          <span className="vt-wifi">Wi-Fi de l’école</span>
          <svg viewBox="0 0 200 120" preserveAspectRatio="none">
            <path className="vt-trait" d="M0 60 C 60 0, 140 120, 200 60" />
            {paquet && (
              <circle key={Date.now()} className="vt-paquet" r="7">
                <animateMotion dur="1.1s" fill="freeze" path="M0 60 C 60 0, 140 120, 200 60"
                  keyPoints={paquet === "pc" ? "0;1" : "1;0"} keyTimes="0;1" calcMode="linear" />
              </circle>
            )}
          </svg>
        </div>
        <div className={`vt-pc-zone ${flash === "pc" ? "vt-flash" : ""}`}>
          <Pile actif={pc} appareil="pc" />
        </div>
        <div className={`vt-toast ${toast ? "vt-on" : ""}`} role="status">
          <Check className="h-4 w-4" aria-hidden="true" /><span>{toast ?? ""}</span>
        </div>
      </div>
      <div className="vt-actions">
        {BOUTONS.map((b, i) => (
          <button
            key={b.label}
            type="button"
            aria-pressed={actif === i}
            className={`vt-bouton ${actif === i ? "vt-bouton-on" : ""}`}
            onClick={() => { manuel.current = true; setActif(i); envoyer(b); }}
          >
            {b.label}
          </button>
        ))}
      </div>
      <p className="vt-etat" aria-live="polite">{etat}</p>
    </div>
  );
}

// ── Parcours de l'année ─────────────────────────────────────
export function ParcoursAnnee() {
  const [actif, setActif] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) setActif(Number((e.target as HTMLElement).dataset.i)); });
    }, { rootMargin: "-45% 0px -45% 0px" });
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);
  const etape = ETAPES[actif];
  return (
    <section id="parcours" className="py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Une année avec le logiciel</p>
        <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Faites défiler : l’écran suit votre année.</h2>
        <div className="vt-recit">
          <div className="vt-etapes">
            <span className="vt-rempli" style={{ height: `${(actif / (ETAPES.length - 1)) * 100}%` }} />
            {ETAPES.map((e, i) => (
              <div key={i} ref={(r) => { refs.current[i] = r; }} data-i={i} className={`vt-etape ${i === actif ? "vt-actif" : ""}`}>
                <span className="vt-point" aria-hidden="true" />
                <span className="vt-quand">{e.quand}</span>
                <h3>{e.titre}</h3>
                <p>{e.texte}</p>
                <img className="vt-mini vt-portable" src={imgPc(e.pc)} alt={`${ECRANS[e.pc].titre} sur ordinateur`} width={1500} height={836} loading="lazy" decoding="async" />
              </div>
            ))}
          </div>
          <div className="vt-collant" aria-live="polite">
            <div className="relative">
              <Pile actif={etape.pc} appareil="pc" />
              <div className="vt-tel-flottant"><Pile actif={etape.tel} appareil="tel" /></div>
            </div>
            <div className="vt-compteur" aria-hidden="true">
              {ETAPES.map((_, i) => <i key={i} className={i === actif ? "vt-on" : ""} />)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ── Trois atouts de la synchronisation ──────────────────────
export function AtoutsWifi() {
  const atouts = [
    { icon: Wifi, titre: "Sans Internet", texte: "Le Wi-Fi de l’école suffit : aucune donnée ne quitte l’établissement." },
    { icon: ArrowLeftRight, titre: "Dans les deux sens", texte: "La direction envoie les classes et les élèves, l’enseignant renvoie l’appel et les notes." },
    { icon: Camera, titre: "Photos comprises", texte: "Les photos des élèves suivent aussi, pour les cartes scolaires et les bulletins." },
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 pb-6 sm:px-6 lg:px-8">
      <div className="grid gap-5 md:grid-cols-3">
        {atouts.map((a) => (
          <article key={a.titre} className="card-hover rounded-2xl border bg-card p-6">
            <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-orange-600/10 text-orange-700 dark:text-orange-400">
              <a.icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-base font-semibold">{a.titre}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{a.texte}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

// ── Galerie des écrans ───────────────────────────────────────
export function GalerieEcrans() {
  const [vue, setVue] = useState<"pc" | "tel">("pc");
  const [ouvert, setOuvert] = useState<number | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dlg.current; if (!d) return;
    if (ouvert !== null && !d.open) d.showModal();
    if (ouvert === null && d.open) d.close();
  }, [ouvert]);

  const aller = (pas: number) => setOuvert((k) => (k === null ? k : (k + pas + ECRANS.length) % ECRANS.length));
  const src = (i: number) => (vue === "pc" ? imgPc(i) : imgTel(i));

  return (
    <section id="apercu" className="vt-galerie py-16 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-primary">Tout le logiciel en images</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{ECRANS.length} écrans, sur ordinateur et sur téléphone.</h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
              Captures de la version 2.3.35 sur Windows et 2.3.36 sur Android, avec une école fictive. Touchez un écran pour l’agrandir.
            </p>
          </div>
          <div className="vt-bascule" role="group" aria-label="Choisir l’appareil">
            <button type="button" aria-pressed={vue === "pc"} onClick={() => setVue("pc")}>Ordinateur</button>
            <button type="button" aria-pressed={vue === "tel"} onClick={() => setVue("tel")}>Téléphone</button>
          </div>
        </div>
        <div className={`vt-grille ${vue === "pc" ? "vt-vue-pc" : "vt-vue-tel"}`}>
          {ECRANS.map((e, i) => (
            <button key={`${vue}-${i}`} type="button" className="vt-vignette" onClick={() => setOuvert(i)} aria-label={`Agrandir : ${e.titre}`}>
              <span className="vt-v-img">
                <img src={src(i)} alt="" width={vue === "pc" ? 1500 : 560} height={vue === "pc" ? 836 : 1160} loading="lazy" decoding="async" />
              </span>
              <span className="vt-v-txt">
                <b>{e.titre}</b>
                {vue === "pc" && <span>{e.texte}</span>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <dialog ref={dlg} className="vt-visionneuse" aria-label="Écran agrandi" onClose={() => setOuvert(null)}
        onClick={(ev) => { if (ev.target === dlg.current) setOuvert(null); }}
        onKeyDown={(ev) => { if (ev.key === "ArrowRight") aller(1); if (ev.key === "ArrowLeft") aller(-1); }}>
        {ouvert !== null && (
          <>
            <button type="button" className="vt-v-fermer" aria-label="Fermer" onClick={() => setOuvert(null)}><X className="h-5 w-5" /></button>
            <button type="button" className="vt-v-nav vt-v-prec" aria-label="Écran précédent" onClick={() => aller(-1)}><ChevronLeft className="h-6 w-6" /></button>
            <figure>
              <img src={src(ouvert)} alt={`${ECRANS[ouvert].titre} sur ${vue === "pc" ? "ordinateur" : "téléphone Android"}`} />
              <figcaption><b>{ECRANS[ouvert].titre}</b><span>{ECRANS[ouvert].texte}</span></figcaption>
            </figure>
            <button type="button" className="vt-v-nav vt-v-suiv" aria-label="Écran suivant" onClick={() => aller(1)}><ChevronRight className="h-6 w-6" /></button>
          </>
        )}
      </dialog>
    </section>
  );
}
