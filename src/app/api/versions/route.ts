import { db } from "@/lib/db";
import { ok, handle, withPublicLicenseCors } from "@/lib/api-helpers";

const currentRelease = {
  id: "release-2.3.35",
  version: "2.3.35",
  channel: "stable",
  releaseDate: new Date("2026-12-05T00:00:00.000Z"),
  fileSizeMb: 10.1,
  minOs: "Android 5.1 ou supérieur, téléphone ou tablette",
  installerName: "APK Android",
  downloadUrl: "/downloads/Gestion-Scolaire-Pro-v2.3.35.apk",
  changelog: "## Version 2.3.35 (Android)\n- Comptes en ligne : un compte créé dans GSPP (directeur, adjoint, enseignant) se reconnecte sur un autre téléphone ou PC avec le même identifiant et le même mot de passe, sans recréer de compte.\n- Compte du site : l'e-mail et le mot de passe de gestionscolaire.pro ouvrent aussi l'application.\n- Paramètres : nouvelle carte « Comptes en ligne » (code de l'école, synchronisation).\n- Reprend toutes les nouveautés de la 2.3.34.",
  md5: "a49a0aceb3d48cf9f7ec901836c8d917",
  downloads: 0,
  active: true,
  createdAt: new Date("2026-12-05T00:00:00.000Z"),
  updatedAt: new Date("2026-12-05T00:00:00.000Z"),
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
    id: "cantine-android-1.0.0",
    product: "CANTINE",
    platform: "ANDROID",
    version: "1.0.0",
    channel: "stable",
    releaseDate: "2026-11-25T00:00:00.000Z",
    fileSizeMb: null as number | null,
    installerName: "Cantine Pro pour Android (APK)",
    downloadUrl: "/downloads/Cantine-Pro-v1.0.0.apk",
    changelog: "## Cantine Pro 1.0.0\n- Première version : présences, repas, vivres, CFC et registres.",
    md5: null as string | null,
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
