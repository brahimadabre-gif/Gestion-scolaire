// Tutoriels vidéo de la chaîne YouTube @GESTIONSCOLAIREPRO.
// Pour ajouter une vidéo : ajouter une ligne ici et sa miniature dans
// public/videos/<slug>.jpg (640 px de large). `youtubeId: null` = « bientôt ».

export const YOUTUBE_CHANNEL = {
  handle: "@GESTIONSCOLAIREPRO",
  url: "https://www.youtube.com/@GESTIONSCOLAIREPRO",
  subscribeUrl: "https://www.youtube.com/@GESTIONSCOLAIREPRO?sub_confirmation=1",
};

export const VIDEO_PLAYLISTS = [
  "Démarrer",
  "Élèves et classes",
  "Notes et bulletins",
  "Appel et assiduité",
  "Documents de l'élève",
  "Caisse",
  "EPS",
  "Administration",
  "Sauvegarde",
] as const;
export type VideoPlaylist = (typeof VIDEO_PLAYLISTS)[number];

export interface TutorialVideo {
  number: number;
  slug: string;
  title: string;
  summary: string;
  playlist: VideoPlaylist;
  /** Durée « m:ss » */
  duration: string;
  youtubeId: string | null;
}

export const TUTORIAL_VIDEOS: TutorialVideo[] = [
  { number: 1, slug: "01-presentation-et-installation", title: "Découvrir et installer Gestion Scolaire Pro Plus", summary: "À quoi sert le logiciel, puis son installation sur ordinateur et sur Android.", playlist: "Démarrer", duration: "1:46", youtubeId: "ZIuaIfRlVM0" },
  { number: 2, slug: "02-creer-le-compte-directeur", title: "Créer le compte directeur et se connecter", summary: "Identifiants, mot de passe et code de secours au premier lancement.", playlist: "Démarrer", duration: "2:04", youtubeId: "fWsDnUQPpHQ" },
  { number: 3, slug: "03-inscrire-un-eleve", title: "Inscrire un nouvel élève", summary: "La fiche de l'élève remplie pas à pas.", playlist: "Élèves et classes", duration: "2:02", youtubeId: "7ZjMe5R4ErY" },
  { number: 4, slug: "04-importer-une-liste", title: "Importer une liste d'élèves", summary: "Toute une classe d'un coup depuis Excel, Word, PDF ou une photo.", playlist: "Élèves et classes", duration: "1:27", youtubeId: "teIP5u_InFQ" },
  { number: 5, slug: "05-imprimer-la-liste-de-classe", title: "Imprimer la liste de classe", summary: "Effectifs garçons / filles et en-tête de l'école.", playlist: "Élèves et classes", duration: "1:18", youtubeId: "fX2lHtMItHA" },
  { number: 6, slug: "06-creer-les-matieres", title: "Créer les matières, coefficients et barèmes", summary: "Régler les matières de chaque classe avant les notes.", playlist: "Notes et bulletins", duration: "1:28", youtubeId: "cTmjSyjud7w" },
  { number: 7, slug: "07-saisir-les-notes", title: "Saisir les notes d'une composition", summary: "Les notes élève par élève, sans erreur.", playlist: "Notes et bulletins", duration: "1:22", youtubeId: "Ux3zywiaxJ4" },
  { number: 8, slug: "08-voir-le-classement", title: "Voir le classement d'une classe", summary: "Rangs, moyennes et admis calculés automatiquement.", playlist: "Notes et bulletins", duration: "1:15", youtubeId: "nigHTWh-Y5U" },
  { number: 9, slug: "09-imprimer-les-bulletins", title: "Imprimer les bulletins scolaires", summary: "Un élève ou toute la classe, prêts à signer.", playlist: "Notes et bulletins", duration: "1:23", youtubeId: "u9BKKksVDPM" },
  { number: 10, slug: "10-faire-l-appel", title: "Faire l'appel et suivre les absences", summary: "Matin et après-midi, puis l'assiduité de chaque élève.", playlist: "Appel et assiduité", duration: "1:19", youtubeId: "dAPQE26cZFI" },
  { number: 11, slug: "11-certificat-de-scolarite", title: "Délivrer un certificat de scolarité", summary: "Le document prêt à imprimer en quelques clics.", playlist: "Documents de l'élève", duration: "1:21", youtubeId: "X7UJqBNlZvs" },
  { number: 12, slug: "12-dossier-individuel-de-l-eleve", title: "Le dossier individuel de l'élève", summary: "Extrait de naissance, fiche individuelle et pièces.", playlist: "Documents de l'élève", duration: "1:15", youtubeId: "23hvoOG6dE4" },
  { number: 13, slug: "13-encaisser-un-paiement", title: "Encaisser un paiement et imprimer le reçu", summary: "Le reste à payer se calcule tout seul.", playlist: "Caisse", duration: "1:24", youtubeId: "mOTz5y21T4k" },
  { number: 14, slug: "14-enregistrer-une-depense", title: "Enregistrer une dépense", summary: "Chaque sortie d'argent de la caisse.", playlist: "Caisse", duration: "1:07", youtubeId: "LJ3fv-9kTSs" },
  { number: 15, slug: "15-payer-les-salaires", title: "Payer les salaires", summary: "Le personnel payé et le bulletin de paie imprimé.", playlist: "Caisse", duration: "1:07", youtubeId: "dZQBdkiVT0c" },
  { number: 16, slug: "16-groupes-d-eps-et-tailles", title: "Saisir les tailles et former les groupes d'EPS", summary: "Des groupes équilibrés en quelques minutes.", playlist: "EPS", duration: "1:05", youtubeId: "euqXxcJgUUo" },
  { number: 17, slug: "17-eps-grandes-classes", title: "EPS grandes classes : course, clubs et équipes", summary: "CE2, CM1 et CM2 : deux séances de course.", playlist: "EPS", duration: "1:11", youtubeId: "p5NPNKTjZlg" },
  { number: 18, slug: "18-registre-matricule", title: "Le registre matricule de l'école", summary: "Le numéro d'ordre devient le matricule de l'élève.", playlist: "Administration", duration: "1:08", youtubeId: "rCdYaE7pvGQ" },
  { number: 19, slug: "19-rapport-fin-annee", title: "Préparer le rapport de fin d'année", summary: "Résultats, compte rendu et permanence.", playlist: "Administration", duration: "1:12", youtubeId: "mt3hE-9_cpE" },
  { number: 20, slug: "20-passage-de-classe-classeur", title: "Passage de classe et archives", summary: "Les admis passent en classe supérieure, l'année est archivée.", playlist: "Administration", duration: "1:10", youtubeId: "YCUZ1zXWTC0" },
  { number: 21, slug: "21-sauvegarde-et-restauration", title: "Sauvegarder et restaurer les données", summary: "Ne plus jamais perdre une année de travail.", playlist: "Sauvegarde", duration: "1:15", youtubeId: "NoqRNcxEumo" },
  { number: 22, slug: "22-synchroniser-plusieurs-appareils", title: "Synchroniser plusieurs appareils", summary: "Direction et enseignants travaillent ensemble.", playlist: "Sauvegarde", duration: "1:36", youtubeId: "MAP_0nSh3YM" },
];

export const PUBLISHED_VIDEOS = TUTORIAL_VIDEOS.filter((v) => v.youtubeId);

export function videoThumb(v: TutorialVideo) {
  return `/videos/${v.slug}.jpg`;
}

/** Durée moyenne des vidéos publiées, à 10 secondes près, pour l'affichage (« 1 min 20 ») */
export function averageDuration(): string {
  const secs = PUBLISHED_VIDEOS.map((v) => {
    const [m, s] = v.duration.split(":").map(Number);
    return m * 60 + s;
  });
  const moyenne = Math.round(secs.reduce((a, b) => a + b, 0) / secs.length / 10) * 10;
  return moyenne % 60 ? `${Math.floor(moyenne / 60)} min ${moyenne % 60}` : `${moyenne / 60} min`;
}
