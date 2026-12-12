"use client";

// ── Page Télécharger — détection OS, version, installation ──
import { useEffect, useState, useSyncExternalStore } from "react";
import { navigate, useRoute } from "../router";
import { useAuth } from "../auth-context";
import { PageHero } from "../page-hero";
import { Section, SectionHeading } from "../ui-bits";
import { formatDate } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { DeveloperContact } from "../developer-contact";
import ReactMarkdown from "react-markdown";
import {
  LogIn, Monitor, Smartphone, Download as DownloadIcon,
  HardDrive, Cpu, MemoryStick, ShieldCheck, PackageCheck, LifeBuoy, Info, UtensilsCrossed,
} from "lucide-react";

type OS = "windows" | "android" | "other";

function detectOS(): OS {
  if (typeof navigator === "undefined") return "other";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("win")) return "windows";
  if (ua.includes("android")) return "android";
  if (ua.includes("mobile")) return "other";
  return "other";
}

// Snapshot stable pour useSyncExternalStore (client) — évite les écarts d'hydratation
let cachedOs: OS | null = null;
function getClientOs(): OS {
  if (cachedOs === null) cachedOs = detectOS();
  return cachedOs;
}
const subscribeNoop = () => () => {};
const getServerOs = () => "other" as OS;

const ANDROID_INSTALLER_URL = "/downloads/Gestion-Scolaire-Pro-v2.3.41.apk";
const ANDROID_INSTALLER_NAME = "Gestion-Scolaire-Pro-v2.3.41.apk";
const ANDROID_VERSION = "2.3.41";
const ANDROID_FILE_SIZE = "15 Mo";
const WINDOWS_VERSION = "2.3.41";
const WINDOWS_STORE_URL = "https://apps.microsoft.com/detail/9N71Q8PTCPCZ?hl=fr-011&gl=CI&ocid=pdpshare";
// Ma Cantine Scolaire (logiciel de gestion de la cantine) : fiche Microsoft Store officielle
const CANTINE_STORE_URL = "https://apps.microsoft.com/detail/9PL8DLSPD4J9?hl=fr-FR&gl=CI";
const CANTINE_ANDROID_URL = "/downloads/Ma-Cantine-Scolaire-1.0.18.apk";
const CANTINE_ANDROID_NAME = "Ma-Cantine-Scolaire-1.0.18.apk";
const CANTINE_ANDROID_SIZE = "19 Mo";

// Chaque plateforme a sa propre version : la page n'affiche plus la version
// Windows avec le fichier Android (ou l'inverse).
const CHANGELOG: Record<"windows" | "android", string> = {
  windows: [
    `## Version ${WINDOWS_VERSION} — Windows`,
    "- **Impression du Rangement** : colonnes ajustées au nombre de matières (le total et la décision ne débordent plus), notes centrées quand un nom long passe sur deux lignes.",
    "- **Tableau de bord** : le taux de réussite d'une classe est calculé comme dans le Rangement.",
    "- **Groupe d'EPS (CE2, CM1, CM2)** : le bouton Imprimer ouvre la fenêtre de choix du modèle ; document Classique sur une page A4 avec les signatures de l'enseignant(e) et du Directeur, cadre du Directeur à droite.",
    "- **Recherche** : une seule loupe dans les cases « Rechercher un élève ».",
    "- Reprend les nouveautés de la 2.3.40 :",
    "- **Tableau de bord CP1 à CE2** : quand une classe est choisie, la répartition des moyennes, l'évolution, les moyennes par matière et la ligne « École » sont maintenant sur 10, comme la moyenne de la classe.",
    "- Reprend les nouveautés de la 2.3.39 :",
    "- **Groupe d'EPS, nouveau tableau de bord** (CP1, CP2, CE1) : tailles moyennes, filles / garçons et groupes en cartes, en mode clair, confort ou sombre.",
    "- **Groupe d'EPS, impression** : 5 modèles au choix pour toutes les classes, présentés en miniatures, avec les signatures électroniques de l'enseignant(e) et du Directeur ajoutées automatiquement.",
    "- **Saisie des notes** : la touche Entrée sur la dernière note passe à l'élève suivant ; onglets de compositions plus lisibles ; bouton « + Ajouter une composition » qui propose le bon numéro.",
    "- **Calculs** : écarts de 0,01 corrigés sur les moyennes annuelles CP-CE, les moyennes de classe et le tableau de bord.",
    "- Reprend les nouveautés de la 2.3.38 :",
    "- **Import intelligent** : nouvelle fenêtre de vérification, grande et sans défilement de côté, avec les compteurs garçons, filles, redoublants et « à vérifier » mis à jour en direct.",
    "- **Listes en noir** : quand tous les noms sont écrits en noir, filles et garçons sont reconnus grâce à la colonne Genre (F / M) ; les listes avec les filles en rouge fonctionnent comme avant.",
    "- **Dates de naissance** : colonnes « Nom » et « Prénoms » séparées bien lues, intitulé « Date de naissance » sur deux lignes reconnu, dates importées.",
    "- **Rangement** : le nombre d'admis, de refusés et les pourcentages des tableaux du bas correspondent aux vrais résultats.",
    "- **Saisie des notes** : bouton « Exporter PDF » retiré.",
    "- Reprend les nouveautés de la 2.3.37 :",
    "- **Ouverture directe** : avec « Se souvenir de moi », le logiciel s'ouvre directement sur le tableau de bord, sans écran verrouillé ni mot de passe ; l'écran verrouillé n'apparaît que si vous cliquez sur 🔒 Verrouiller.",
    "- **Fluidité** : changement de page plus léger, Bulletins s'ouvre plus vite (testé avec 650 élèves).",
    "- **Import intelligent des élèves** : une liste de classe enregistrée en quelques secondes depuis un fichier Excel, Word, PDF ou une simple photo, sans connexion Internet ; en-têtes officiels et signatures ignorés, relecture avant l'enregistrement, pas de doublons.",
    "- Reprend les nouveautés de la 2.3.36 :",
    "- **Explication vocale** : dans l'assistant, « Écouter l'explication » lit à voix haute l'explication de la page affichée (22 pages), avec sous-titres ; écrivez aussi « explique cette page ».",
    "- **Bulletins** : les couleurs du pays choisi (Burkina Faso, etc.) sont bien appliquées, même pour une école enregistrée avant ce choix.",
    "- **Mises à jour** : les corrections du logiciel sont prises en compte dès le redémarrage.",
    "- Reprend les nouveautés de la 2.3.35 :",
    "- **Sécurité des comptes en ligne** : un ordinateur qui a déjà ses comptes n'accepte que ses propres comptes, et un ordinateur relié à une école n'accepte que les comptes de cette école.",
    "- **Comptes en ligne** : un compte créé dans GSPP (directeur, adjoint, enseignant) se reconnecte sur un autre PC ou téléphone avec le même identifiant et le même mot de passe, sans recréer de compte ; l'e-mail et le mot de passe du site ouvrent aussi le logiciel.",
    "- **Écran verrouillé** : le logiciel verrouillé demande le mot de passe et permet de « Changer d'utilisateur ».",
    "- Reprend les nouveautés de la 2.3.32 :",
    "- **Carte scolaire** : cartes de toute la classe (photo, nom, matricule, QR code, code-barres), 6 modèles, impression A4 recto et verso côte à côte ou carte PVC recto-verso, et export PDF.",
    "- **Certificats et fiche scolaire** : liste « Modèle » avec 5 nouveaux modèles aux couleurs de la République.",
    "- **Bulletins** : 3 nouveaux modèles (A, C en couleur, E) en plus du Classique ; signature du directeur imprimée à la bonne taille ; une nouvelle signature remplace l'ancienne.",
    "- **Photos des élèves** : vignettes dans Gestion des élèves et dans la liste des bulletins.",
    "- **Synchronisation Wi-Fi** : notes, absences et photos échangées entre la direction et les enseignants dans les deux sens, plus rapidement.",
    "- **Messages de Gestion Scolaire Pro Plus** : les annonces importantes s'affichent dans une fenêtre à l'ouverture du logiciel.",
    "- **Rappel de paiement** et **licences** : compte à rebours avant l'échéance ; la vérification auprès du serveur fonctionne de nouveau.",
    "- Reprend les nouveautés de la 2.3.31 :",
    "- **Barre du haut plus élégante** : thème, licences, contact et verrouillage regroupés dans une capsule orange qui s'ouvre au survol.",
    "- **Bouton « 🔒 Verrouiller »** : le logiciel se verrouille d'un clic, sans fermer la session.",
    "- **Mise à jour Microsoft Store** : la fenêtre affiche le bon numéro de la nouvelle version.",
    "- **Écrans modernisés** : Saisie des notes, Bulletins, Rangement, Liste de classe, Gestion des élèves, Matières, EPS, Convertisseur, Synchronisation, Admission exceptionnelle, Fiches de séance.",
    "- **Registre d'appel et Assiduité** refaits, affichage jusqu'à 10 fois plus rapide ; **Progression** en 3 colonnes.",
    "- **Rapport de fin d'année** : chiffres modifiables avec recalcul automatique.",
    "- **Documents imprimés** (âges, effectifs, nationalités) : aperçu et choix des couleurs ; impressions sans page blanche ni tableau coupé.",
    "- **Assistants** au choix (BRAHIMA, Mme YEO, Mme KONE, HIBOU) ; **signature importée** nette et centrée ; **notifications** plus courtes.",
    "- Reprend les versions 2.3.22 à 2.3.26 : tableau de bord refait, Caisse et bulletin de salaire, convertisseur PDF ↔ Word/Excel, fenêtres de confirmation modernes.",
  ].join("\n"),
  android: [
    `## Version ${ANDROID_VERSION} — Android`,
    "- **Impression du Rangement** : colonnes ajustées au nombre de matières (le total et la décision ne débordent plus), notes centrées quand un nom long passe sur deux lignes.",
    "- **Tableau de bord** : le taux de réussite d'une classe est calculé comme dans le Rangement.",
    "- **Groupe d'EPS (CE2, CM1, CM2)** : le bouton Imprimer ouvre la fenêtre de choix du modèle ; document Classique sur une page A4 avec les signatures de l'enseignant(e) et du Directeur, cadre du Directeur à droite.",
    "- **Recherche** : une seule loupe dans les cases « Rechercher un élève ».",
    "- Reprend les nouveautés de la 2.3.40 :",
    "- **Tableau de bord CP1 à CE2** : quand une classe est choisie, la répartition des moyennes, l'évolution, les moyennes par matière et la ligne « École » sont maintenant sur 10, comme la moyenne de la classe.",
    "- Reprend les nouveautés de la 2.3.39 :",
    "- **Groupe d'EPS, nouveau tableau de bord** (CP1, CP2, CE1) : tailles moyennes, filles / garçons et groupes en cartes, en mode clair, confort ou sombre.",
    "- **Groupe d'EPS, impression** : 5 modèles au choix en miniatures, avec les signatures électroniques de l'enseignant(e) et du Directeur ajoutées automatiquement.",
    "- **Saisie des notes** : onglets de compositions plus lisibles et bouton « + Ajouter une composition ».",
    "- **Calculs** : écarts de 0,01 corrigés sur les moyennes annuelles CP-CE et les moyennes de classe.",
    "- **Essai gratuit protégé** : la date de début de l'essai de 30 jours est gardée par le site ; désinstaller puis réinstaller l'application ne redonne plus un nouvel essai sur le même téléphone. Sans Internet, rien ne change.",
    "- **Import intelligent, nouvelle fenêtre** : grande fenêtre de vérification sans défilement de côté, compteurs garçons, filles, redoublants et « à vérifier » en direct.",
    "- **Import intelligent, meilleure lecture** : listes tout en noir reconnues grâce à la colonne Genre (F / M), colonnes Nom et Prénoms séparées, dates de naissance lues même quand l'intitulé est sur deux lignes ; photos lues plus vite sur les petits téléphones.",
    "- **Rangement** : le nombre d'admis, de refusés et les pourcentages correspondent aux vrais résultats.",
    "- **Gestion des matières** : l'écran ne se fige plus après la saisie d'une matière au clavier.",
    "- **Saisie des notes** : bouton « Exporter PDF » retiré.",
    "- **Import intelligent des élèves** : une liste de classe enregistrée en quelques secondes depuis un fichier Excel, Word, PDF ou une photo de la liste ; relecture avant l'enregistrement, pas de doublons.",
    "- **Pays de l'école** : dans Paramètres → En-tête officiel, choisissez la Côte d'Ivoire, le Burkina Faso ou le Mali ; intitulés, emblème et couleurs du pays sur les bulletins, certificats, carte scolaire, caisse et cours de renforcement.",
    "- **Explication vocale (tablette)** : dans l'assistant, « Écouter l'explication » lit à voix haute l'explication de la page affichée (22 pages), avec sous-titres ; écrivez aussi « explique cette page ».",
    "- **Sécurité des comptes en ligne** : un téléphone qui a déjà ses comptes n'accepte que ses propres comptes, et un téléphone relié à une école n'accepte que les comptes de cette école. Un compte d'une autre école ou du site ne peut plus ouvrir les données d'un autre appareil.",
    "- **Comptes en ligne** : un compte créé dans GSPP (directeur, adjoint, enseignant) se reconnecte sur un autre téléphone ou PC avec le même identifiant et le même mot de passe, sans recréer de compte ; l'e-mail et le mot de passe du site ouvrent aussi l'application.",
    "- **Carte scolaire** : cartes de toute la classe (photo, nom, matricule, QR code, code-barres), 6 modèles, impression A4 recto et verso côte à côte ou carte PVC, et export PDF.",
    "- **Certificats et fiche scolaire** : liste « Modèle » avec 5 nouveaux modèles aux couleurs de la République.",
    "- **Bulletins** : 3 nouveaux modèles (A, C en couleur, E) ; sur téléphone le bulletin s'affiche en entier, avec un bouton « Taille réelle » pour lire les détails.",
    "- **Photos des élèves** : vignettes dans Gestion des élèves et dans la liste des bulletins.",
    "- **Synchronisation Wi-Fi** : notes, absences et photos échangées avec la direction dans les deux sens, plus rapidement.",
    "- **Messages de Gestion Scolaire Pro Plus** : les annonces importantes s'affichent dans une fenêtre à l'ouverture de l'application (« J'ai compris » ou « Plus tard »).",
    "- **Rappel de paiement** : compte à rebours avant l'échéance ; vos données ne sont jamais effacées et l'accès revient automatiquement dès que le paiement est confirmé.",
    "- **Licences** : la vérification auprès du serveur fonctionne de nouveau ; une nouvelle clé efface l'ancien blocage.",
    "- **Avis de mise à jour** : le logiciel prévient dès qu'une nouvelle version Android est en ligne et propose de la télécharger (vos données sont sauvegardées avant).",
    "- **Tableau récapitulatif** : les cartes Effectif total, Filles, Garçons, Doublants et Non doublants s'affichent sans déborder sur téléphone.",
    "- **Écrans modernisés** : Convertisseur, EPS, Matières, Bulletins, Liste de classe, Tableau récapitulatif, Rangement, Gestion des élèves, Rapport de fin d'année, Registre matricule et Contacts des parents.",
    "- **Registre d'appel** : la semaine en haut, bascule P / A matin et après-midi, liste des absents du jour et élèves à surveiller.",
    "- **Assiduité** : 5 indicateurs, taux de chaque élève, badge Régulier / Non régulier ; affichage jusqu'à 10 fois plus rapide.",
    "- **Progression** : nouvelle vue « Données » en 3 colonnes (périodes, leçons de la semaine, fiche modifiable sur place).",
    "- **Rapport de fin d'année** : les chiffres de chaque classe se corrigent directement dans le tableau, avec recalcul automatique.",
    "- **Documents imprimés** (âges, effectifs, nationalités) : aperçu et choix des couleurs ; impressions sans page blanche ni tableau coupé.",
    "- **Signature importée** nette et centrée, **listes déroulantes** entourées d'orange, **notifications** plus courtes.",
    "- Reprend les nouveautés de la 2.3.26 : fenêtres de confirmation modernes, documents de l'élève regroupés, groupe d'EPS par taille.",
  ].join("\n"),
};

// Compte un clic sur un bouton « Télécharger » (anonyme, voir /api/downloads). N'empêche jamais le téléchargement.
function compterTelechargement(produit: "GSPP" | "CANTINE", plateforme: "WINDOWS" | "ANDROID", version?: string) {
  try {
    void fetch("/api/downloads", {
      method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ produit, plateforme, version }),
    }).catch(() => undefined);
  } catch { /* rien */ }
}

export function DownloadPage() {
  const { user, subscription } = useAuth();
  // OS détecté automatiquement (client uniquement) — l'utilisateur peut le changer via les onglets
  const detectedOs = useSyncExternalStore(subscribeNoop, getClientOs, getServerOs);
  const [selectedOs, setSelectedOs] = useState<OS | null>(null);
  const os: OS = selectedOs ?? detectedOs;
  const platform = os === "android" ? "android" : "windows";
  // Lien « /telecharger?logiciel=cantine » (bandeau, accueil, pied de page) : aller au bloc Ma Cantine Scolaire
  const { query } = useRoute();
  const versCantine = query.logiciel === "cantine";
  useEffect(() => {
    if (!versCantine) return;
    const t = window.setTimeout(() => {
      document.getElementById("ma-cantine-scolaire")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 150);
    return () => window.clearTimeout(t);
  }, [versCantine, os]);
  const currentVersion = platform === "android" ? ANDROID_VERSION : WINDOWS_VERSION;
  const requirements = platform === "android"
    ? [
        { icon: Smartphone, label: "Système", value: "Android 5.1 ou supérieur, téléphone ou tablette" },
        { icon: HardDrive, label: "Fichier", value: `APK de ${ANDROID_FILE_SIZE}` },
        { icon: ShieldCheck, label: "Abonnement", value: "5 000 FCFA par an et par appareil" },
      ]
    : [
        { icon: Monitor, label: "Système", value: "Windows 10 64 bits ou supérieur" },
        { icon: MemoryStick, label: "Mémoire", value: "4 Go de RAM (8 Go recommandés)" },
        { icon: HardDrive, label: "Espace disque", value: "500 Mo disponibles" },
      ];
  const osLabel: Record<OS, string> = {
    windows: "Windows",
    android: "Android",
    other: "votre système",
  };

  // Configuration minimale de Gestion Scolaire Pro Plus
  const configMinimale = (
    <div className="mt-6 grid gap-4 border-t pt-6 text-left sm:grid-cols-3">
      {requirements.map((c) => (
        <div key={c.label} className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-orange-700 dark:text-orange-400">
            <c.icon className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{c.label}</p>
            <p className="mt-0.5 text-sm">{c.value}</p>
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <main id="contenu">
      <PageHero
        eyebrow="Téléchargement"
        title="Télécharger Gestion Scolaire Pro Plus"
        description="Gestion Scolaire Pro Plus est disponible sur Windows via Microsoft Store et sur Android. Téléchargez le logiciel et contactez le développeur pour obtenir une clé d’activation."
      />

      {/* Bloc de téléchargement principal */}
      <Section>
          <div className="mx-auto max-w-4xl">
            <div className="rounded-3xl border bg-card p-8 shadow-lg sm:p-10">
              <div className="flex flex-col items-center gap-6 text-center">
                <div
                  className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-br from-orange-600 to-orange-800 text-white shadow-xl shadow-orange-600/25"
                  aria-hidden="true"
                >
                  <PackageCheck className="h-10 w-10" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold">
                    Gestion Scolaire Pro Plus {currentVersion}
                  </h2>
                </div>

                {/* Détection de l'OS */}
                <div className="w-full max-w-md">
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Système détecté : {osLabel[os]}
                  </p>
                  <div className="mb-4 grid grid-cols-2 gap-2" role="group" aria-label="Choix de la plateforme">
                    {(
                      [
                        { id: "windows", icon: Monitor, label: "Windows" },
                        { id: "android", icon: Smartphone, label: "Android" },
                      ] as const
                    ).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => setSelectedOs(o.id)}
                        aria-pressed={os === o.id}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl border px-3 py-3.5 text-xs font-semibold transition ${
                          os === o.id
                            ? "border-orange-600 bg-orange-600/10 text-orange-700 dark:text-orange-400"
                            : "bg-background text-muted-foreground hover:border-ring/50"
                        }`}
                      >
                        <o.icon className="h-5 w-5" aria-hidden="true" />
                        {o.label}
                      </button>
                    ))}
                  </div>

                  {/* La version Windows est distribuée via la page Microsoft Store officielle. */}
                  {os === "windows" ? (
                    <Button asChild size="lg" className="h-auto min-h-12 w-full whitespace-normal rounded-full px-5 py-3 text-center text-[15px] leading-snug sm:text-base">
                      <a href={WINDOWS_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => compterTelechargement("GSPP", "WINDOWS", WINDOWS_VERSION)}>
                        <DownloadIcon className="mr-2 h-5 w-5" aria-hidden="true" />
                        <span>Télécharger depuis <span className="whitespace-nowrap">Microsoft Store</span></span>
                      </a>
                    </Button>
                  ) : os === "android" ? (
                    <Button asChild size="lg" className="h-auto min-h-12 w-full whitespace-normal rounded-full px-5 py-3 text-center text-[15px] leading-snug sm:text-base">
                      <a href={ANDROID_INSTALLER_URL} download={ANDROID_INSTALLER_NAME} onClick={() => compterTelechargement("GSPP", "ANDROID", ANDROID_VERSION)}>
                        <DownloadIcon className="mr-2 h-5 w-5" aria-hidden="true" />
                        <span>Télécharger pour Android{" "}<span className="whitespace-nowrap">v{ANDROID_VERSION} ({ANDROID_FILE_SIZE})</span></span>
                      </a>
                    </Button>
                  ) : (
                    <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300">
                      <p className="flex items-center justify-center gap-2 font-semibold">
                        <Info className="h-4 w-4" aria-hidden="true" />
                        Aucun installateur ajouté
                      </p>
                      <p className="mt-1.5 leading-relaxed">
                        Le téléchargement apparaîtra ici dès qu&apos;un fichier réel aura été ajouté par l&apos;administrateur.
                      </p>
                    </div>
                  )}
                  <p className="mt-3 break-words text-xs text-muted-foreground">
                    {os === "android"
                      ? `Fichier : ${ANDROID_INSTALLER_NAME} · Installer pour Android`
                      : os === "windows"
                        ? "Version Windows officielle · Microsoft Store"
                        : "Choisissez Windows ou Android pour accéder au téléchargement"}
                  </p>

                  {/* Android : configuration minimale juste sous le fichier ; Windows : sous Ma Cantine Scolaire */}
                  {os !== "windows" && configMinimale}

                  {/* Juste après Gestion Scolaire Pro Plus : le logiciel de la cantine scolaire, en BETA 1 (Windows : Microsoft Store ; Android : APK) */}
                  {(os === "windows" || os === "android") && (
                    <div id="ma-cantine-scolaire" className="mt-6 scroll-mt-24 rounded-2xl border border-emerald-600/30 bg-emerald-600/5 p-5 text-left">
                      <div className="flex items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white" aria-hidden="true">
                          <UtensilsCrossed className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="flex flex-wrap items-center gap-2 text-base font-bold">
                            Ma Cantine Scolaire
                            <span className="rounded-full bg-emerald-700 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">BETA 1</span>
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                            Le logiciel de gestion de la cantine scolaire : rationnaires du jour, CFC, vivres et stock,
                            registres et documents de l&apos;administration. Version BETA 1 : vos remarques nous aident à l&apos;améliorer.
                          </p>
                        </div>
                      </div>
                      <Button asChild size="lg" className="mt-4 h-auto min-h-12 w-full whitespace-normal rounded-full bg-emerald-700 px-5 py-3 text-center text-[15px] leading-snug hover:bg-emerald-800 sm:text-base">
                        {os === "android" ? (
                          <a href={CANTINE_ANDROID_URL} download={CANTINE_ANDROID_NAME} onClick={() => compterTelechargement("CANTINE", "ANDROID", "1.0.18")}>
                            <DownloadIcon className="mr-2 h-5 w-5" aria-hidden="true" />
                            <span>Télécharger Ma Cantine Scolaire pour Android <span className="whitespace-nowrap">(version 1.0.18 · {CANTINE_ANDROID_SIZE})</span></span>
                          </a>
                        ) : (
                          <a href={CANTINE_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => compterTelechargement("CANTINE", "WINDOWS")}>
                            <DownloadIcon className="mr-2 h-5 w-5" aria-hidden="true" />
                            <span>Télécharger Ma Cantine Scolaire <span className="whitespace-nowrap">(BETA 1)</span></span>
                          </a>
                        )}
                      </Button>
                      <p className="mt-3 break-words text-center text-xs text-muted-foreground">
                        {os === "android"
                          ? `Ma Cantine Scolaire 1.0.18 · Fichier : ${CANTINE_ANDROID_NAME} · Android 7.0 ou supérieur`
                          : "Ma Cantine Scolaire BETA 1 · Microsoft Store · Windows 10 64 bits ou supérieur"}
                      </p>
                    </div>
                  )}
                  {os === "windows" && configMinimale}
                </div>
              </div>
            </div>

            {/* Raccourcis compte */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-2xl border bg-card p-5">
                <div>
                  <h3 className="text-[15px] font-semibold">Vous avez déjà un compte ?</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Connectez-vous pour activer votre licence.</p>
                </div>
                <Button variant="outline" className="shrink-0 rounded-full" onClick={() => navigate(user ? "/compte" : "/connexion")}>
                  <LogIn className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  {user ? "Mon compte" : "Se connecter"}
                </Button>
              </div>
              <div className="flex items-center justify-between rounded-2xl border bg-card p-5">
                <div>
                  <h3 className="text-[15px] font-semibold">Besoin d&apos;aide pour installer ?</h3>
                  <p className="mt-1 text-sm text-muted-foreground">Suivez le tutoriel pas à pas de la notice.</p>
                </div>
                <Button variant="outline" className="shrink-0 rounded-full" onClick={() => navigate("/notice?section=installation")}>
                  <LifeBuoy className="mr-1.5 h-4 w-4" aria-hidden="true" />
                  Tutoriel d&apos;installation
                </Button>
              </div>
            </div>

            {subscription?.status === "ACTIVE" && (
              <div className="mt-6 rounded-2xl border border-orange-600/30 bg-orange-600/5 p-5 text-sm">
                <p className="flex items-center gap-2 font-semibold text-orange-700 dark:text-orange-400">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  Votre abonnement « {subscription.plan.name} » est actif
                </p>
                <p className="mt-1.5 text-muted-foreground">
                  Installez le logiciel puis activez-le avec la clé de licence affichée dans votre tableau de bord.
                </p>
              </div>
            )}
            <div className="mt-6">
              <DeveloperContact compact />
            </div>
          </div>
      </Section>

      {/* Journal des modifications */}
        <Section className="bg-secondary/40">
          <div className="mx-auto max-w-3xl">
            <SectionHeading
              eyebrow="Historique"
              title={`Nouveautés de la version ${currentVersion}`}
            />
            <div className="prose-neutral mt-10 rounded-2xl border bg-card p-7">
              <ReactMarkdown
                components={{
                  h2: (p) => <h3 className="mb-2 mt-5 text-base font-bold first:mt-0" {...p} />,
                  li: (p) => <li className="mb-1.5 ml-5 list-disc text-sm leading-relaxed text-muted-foreground" {...p} />,
                  strong: (p) => <strong className="font-semibold text-foreground" {...p} />,
                }}
              >
                {CHANGELOG[platform]}
              </ReactMarkdown>
            </div>
          </div>
        </Section>

      {/* Instructions d'installation */}
      <Section>
        <div className="mx-auto max-w-3xl">
          <SectionHeading
            eyebrow="Installation"
            title="Installer le logiciel en 4 étapes"
          />
          <ol className="mt-10 space-y-5">
            {[
              { t: os === "windows" ? "Ouvrez la page Microsoft Store" : "Téléchargez l’application", d: os === "windows" ? "Cliquez sur le bouton ci-dessus pour consulter la fiche officielle de Gestion Scolaire Pro Plus sur Microsoft Store." : "Utilisez le bouton Android ci-dessus pour télécharger le fichier APK." },
              { t: "Installez le logiciel", d: os === "windows" ? "Sur Microsoft Store, cliquez sur « Obtenir » ou « Installer », puis laissez le Store terminer l’installation." : "Ouvrez le fichier APK téléchargé et suivez les instructions affichées par Android." },
              { t: "Ouvrez le logiciel", d: os === "android" ? "Au premier lancement, Gestion Scolaire Pro Plus prépare sa base de données locale sur votre téléphone ou tablette." : "Au premier lancement, Gestion Scolaire Pro Plus prépare sa base de données locale sur votre ordinateur." },
              { t: "Activez votre licence", d: "Contactez le développeur pour obtenir votre clé d’activation. Si une clé est déjà disponible dans votre tableau de bord, copiez-la dans l’écran d’activation du logiciel." },
            ].map((s, i) => (
              <li key={s.t} className="flex gap-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-orange-600 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">{s.t}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{s.d}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-10 rounded-2xl bg-secondary/70 p-5 text-sm">
            <p className="flex items-center gap-2 font-semibold">
              <Smartphone className="h-4 w-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />
              Sur tablette ou téléphone ?
            </p>
            <p className="mt-1.5 text-muted-foreground">
              Gestion Scolaire Pro Plus est disponible sur ordinateur Windows et sur Android.
              Chaque appareil s&apos;active avec sa propre clé : 15 000 FCFA par an pour un ordinateur
              Windows, 5 000 FCFA par an pour un téléphone ou une tablette Android.
            </p>
          </div>
        </div>
      </Section>
    </main>
  );
}
