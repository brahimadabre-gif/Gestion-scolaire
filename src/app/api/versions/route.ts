import { db } from "@/lib/db";
import { ok, handle, withPublicLicenseCors } from "@/lib/api-helpers";

const currentRelease = {
  id: "release-2.3.39",
  version: "2.3.39",
  channel: "stable",
  releaseDate: new Date("2026-12-12T00:00:00.000Z"),
  fileSizeMb: 15.0,
  minOs: "Android 5.1 ou supérieur, téléphone ou tablette",
  installerName: "APK Android",
  downloadUrl: "/downloads/Gestion-Scolaire-Pro-v2.3.39.apk",
  changelog: "## Version 2.3.39 (Android)\n- Essai gratuit : la date de début de l'essai de 30 jours est gardée par le site ; désinstaller puis réinstaller ne redonne plus un nouvel essai sur le même téléphone. Sans Internet, l'application fonctionne comme avant.\n- Import intelligent : nouvelle fenêtre de vérification, sans défilement de côté, avec les compteurs garçons, filles, redoublants et « à vérifier » en direct.\n- Import intelligent : les listes dont tous les noms sont en noir sont reconnues grâce à la colonne Genre (F / M) ; colonnes Nom et Prénoms séparées bien lues ; dates de naissance lues même quand l'intitulé est sur deux lignes.\n- Import intelligent : lecture des photos plus rapide, l'écran ne se fige plus sur les téléphones peu puissants.\n- Rangement : le nombre d'admis, de refusés et les pourcentages correspondent aux vrais résultats.\n- Gestion des matières : l'écran ne se fige plus après la saisie d'une matière au clavier.\n- Saisie des notes : bouton « Exporter PDF » retiré.\n- Reprend toutes les nouveautés de la 2.3.37.",
  md5: "1a42e4ba2a3a93a39f0e850c1d2e6984",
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
