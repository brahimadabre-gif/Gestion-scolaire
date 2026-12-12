import { db } from "@/lib/db";
import { ok, handle, withPublicLicenseCors } from "@/lib/api-helpers";

const currentRelease = {
  id: "release-2.3.41",
  version: "2.3.41",
  channel: "stable",
  releaseDate: new Date("2026-12-12T00:00:00.000Z"),
  fileSizeMb: 15.0,
  minOs: "Android 5.1 ou supérieur, téléphone ou tablette",
  installerName: "APK Android",
  downloadUrl: "/downloads/Gestion-Scolaire-Pro-v2.3.41.apk",
  changelog: "## Version 2.3.41 (Android)\n- Impression du Rangement : colonnes ajustées au nombre de matières (le total et la décision ne débordent plus), notes centrées quand un nom long passe sur deux lignes.\n- Tableau de bord : le taux de réussite d'une classe est calculé comme dans le Rangement.\n- Groupe d'EPS (CE2, CM1, CM2) : le bouton Imprimer ouvre la fenêtre de choix du modèle ; document Classique sur une page A4 avec les signatures de l'enseignant(e) et du Directeur, cadre du Directeur à droite.\n- Recherche : une seule loupe dans les cases « Rechercher un élève ».\n- Tableau de bord (CP1, CP2, CE1, CE2) : quand une classe est choisie, la répartition des moyennes, la moyenne du graphique d'évolution, les moyennes par matière et la ligne « École » sont maintenant sur 10, comme la moyenne de la classe.\n- Groupe d'EPS (CP1, CP2, CE1) : nouveau tableau de bord moderne qui suit le mode clair, confort ou sombre.\n- Groupe d'EPS : 5 modèles d'impression au choix présentés en miniatures, signatures électroniques de l'enseignant(e) et du Directeur ajoutées automatiquement.\n- Saisie des notes : onglets de compositions plus lisibles et bouton « + Ajouter une composition » qui propose le bon numéro.\n- Calculs : écarts de 0,01 corrigés sur les moyennes annuelles CP-CE, les moyennes de classe et le tableau de bord.",
  md5: "71fa1cb695771ff40e67024cb79303eb",
  downloads: 0,
  active: true,
  createdAt: new Date("2026-12-12T00:00:00.000Z"),
  updatedAt: new Date("2026-12-12T00:00:00.000Z"),
};

// Cantine Pro : dernière version publiée par plateforme. À mettre à jour à chaque nouveau setup ou APK
// (version, lien, taille, md5 du fichier). md5 null = le logiciel ouvre seulement la page de téléchargement.
const cantineReleases = {
  pc: {
    id: "cantine-pc-1.0.0",
    product: "CANTINE",
    platform: "PC",
    version: "1.0.0",
    channel: "stable",
    releaseDate: "2026-11-25T00:00:00.000Z",
    fileSizeMb: null as number | null,
    installerName: "Cantine Pro pour Windows",
    downloadUrl: "/downloads/Cantine-Pro-Setup-v1.0.0.exe",
    changelog: "## Cantine Pro 1.0.0\n- Première version : présences, repas, vivres, CFC et registres.",
    md5: null as string | null,
  },
  android: {
    id: "cantine-android-1.0.18",
    product: "CANTINE",
    platform: "ANDROID",
    version: "1.0.18",
    channel: "stable",
    releaseDate: "2026-12-07T00:00:00.000Z",
    fileSizeMb: 18.7 as number | null,
    installerName: "Ma Cantine Scolaire pour Android (APK)",
    downloadUrl: "/downloads/Ma-Cantine-Scolaire-1.0.18.apk",
    changelog: "## Ma Cantine Scolaire 1.0.18\n- Alerte quand un vivre est insuffisant.\n- Vivres sans stock mieux gérés.",
    md5: "5cb3051b2dfadae085e952eca4287c57" as string | null,
  },
};

// GET /api/versions — Dernière version stable active du logiciel (public)
// ?produit=cantine&plateforme=pc|android — version de Cantine Pro (lue par le logiciel lui-même, d'où le CORS).
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  if (params.get("produit")?.toLowerCase() === "cantine") {
    const plateforme = params.get("plateforme")?.toLowerCase() === "android" ? "android" : "pc";
    return withPublicLicenseCors(ok(cantineReleases[plateforme]));
  }
  return handle(async () => {
    const version = await db.softwareVersion.findFirst({
      where: { active: true, channel: "stable" },
      orderBy: { releaseDate: "desc" },
    });
    // Le build de production peut être déployé sans exécuter le seed complet.
    // Ce secours rend la version livrée avec le site téléchargeable dès le déploiement.
    return ok(!version || version.releaseDate < currentRelease.releaseDate ? currentRelease : version);
  });
}
