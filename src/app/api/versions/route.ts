import { db } from "@/lib/db";
import { ok, handle, withPublicLicenseCors } from "@/lib/api-helpers";

const currentRelease = {
  id: "release-2.3.37",
  version: "2.3.37",
  channel: "stable",
  releaseDate: new Date("2026-12-07T00:00:00.000Z"),
  fileSizeMb: 13.9,
  minOs: "Android 5.1 ou supérieur, téléphone ou tablette",
  installerName: "APK Android",
  downloadUrl: "/downloads/Gestion-Scolaire-Pro-v2.3.37.apk",
  changelog: "## Version 2.3.37 (Android)\n- Pays de l'école : Côte d'Ivoire, Burkina Faso ou Mali, avec intitulés, emblème et couleurs du pays sur les bulletins, certificats, carte scolaire, caisse et cours de renforcement.\n- Explication vocale sur tablette : dans l'assistant, « Écouter l'explication » lit la page affichée à voix haute (22 pages).\n- Sécurité des comptes en ligne : un téléphone qui a déjà ses comptes n'accepte que ses propres comptes ; un téléphone relié à une école n'accepte que les comptes de cette école.\n- Comptes en ligne : un compte créé dans GSPP (directeur, adjoint, enseignant) se reconnecte sur un autre téléphone ou PC avec le même identifiant et le même mot de passe, sans recréer de compte.\n- Compte du site : l'e-mail et le mot de passe de gestionscolaire.pro ouvrent aussi l'application.\n- Paramètres : nouvelle carte « Comptes en ligne » (code de l'école, synchronisation).\n- Reprend toutes les nouveautés de la 2.3.34.",
  md5: "f1f2aaf7c5e23fab721259831ee5fecd",
  downloads: 0,
  active: true,
  createdAt: new Date("2026-12-07T00:00:00.000Z"),
  updatedAt: new Date("2026-12-07T00:00:00.000Z"),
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
