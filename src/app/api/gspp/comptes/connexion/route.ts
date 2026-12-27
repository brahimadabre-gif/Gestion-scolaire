import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, logAction, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { detectDevicePlatform } from "@/lib/license-platform";
import { verifyPassword } from "@/lib/auth";
import {
  BLOCAGE_MINUTES, MAX_ECHECS, comptesVisibles, ecolesDuCompte, empreinteLogiciel, estAdmin, normaliserIdentifiant,
  nouveauCodeEcole, relierAppareil, verifierEmpreinte,
} from "@/lib/gspp-comptes";

// POST /api/gspp/comptes/connexion — « J'ai déjà un compte » sur un nouveau PC.
// Corps : { username, password, codeEcole? } (le code école ne sert que si deux écoles
// ont un compte avec le même identifiant).
// Deux sortes de comptes sont acceptées :
//  - un compte créé dans le logiciel (identifiant + mot de passe du logiciel) ;
//  - un compte du site gestionscolaire.pro (e-mail + mot de passe du site) : il devient
//    l'administrateur principal de son école dans les applis (école créée à la première connexion).
// Réponse : { codeEcole, nomEcole, jeton, compteId, admin, comptes } — un administrateur reçoit
// tous les comptes de l'école, un enseignant seulement le sien.
// (23/12/2026) Un 2e appareil ne doit plus s'ouvrir dans une école vide :
//  - même compte dans plusieurs écoles et une seule a des données : c'est elle qui est ouverte ;
//    sinon 409 { codeEcoleRequis, ecoles } et l'utilisateur choisit ;
//  - lister : renvoie seulement les écoles du compte, sans rien relier ni créer ;
//  - demander : e-mail du site sans école → 409 { aucuneEcole } au lieu d'en créer une en silence
//    (nouvelleEcole : l'utilisateur a confirmé).
const corpsSchema = z.object({
  username: z.string().trim().min(1).max(160),
  password: z.string().min(1).max(200),
  codeEcole: z.string().trim().max(40).nullish(),
  lister: z.boolean().nullish(),
  demander: z.boolean().nullish(),
  nouvelleEcole: z.boolean().nullish(),
});
// Chaque vérification de mot de passe coûte du calcul : au-delà, le code de l'école est demandé.
const MAX_VERIFICATIONS = 12;
const REFUS = "Identifiant ou mot de passe incorrect.";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const ip = getClientIp(req);
    const rl = rateLimit(`gsppcnx:${ip}`, 20, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de tentatives. Réessayez dans quelques minutes.", 429);

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const username = normaliserIdentifiant(corps.username);
    const code = corps.codeEcole ? corps.codeEcole.toUpperCase() : null;
    const maintenant = Date.now();

    // 1) Comptes créés dans le logiciel
    const trouves = await db.gsppCompte.findMany({
      where: { username, supprimeLe: null, ...(code ? { ecole: { code } } : {}) },
      include: { ecole: true },
      orderBy: { updatedAt: "desc" },
      take: MAX_VERIFICATIONS + 1,
    });
    const trop = trouves.length > MAX_VERIFICATIONS;
    const candidats = trouves.slice(0, MAX_VERIFICATIONS);
    const valides: typeof candidats = [], rates: typeof candidats = [];
    for (const c of candidats) {
      if (c.bloqueJusqua && c.bloqueJusqua.getTime() > maintenant) continue;
      if (await verifierEmpreinte(corps.password, c.passwordHash)) valides.push(c);
      else if (!c.siteUserId) rates.push(c);
    }

    // 2) Compte du site (e-mail + mot de passe du site)
    if (EMAIL.test(username)) {
      const siteUser = await db.user.findUnique({ where: { email: username } });
      if (siteUser && siteUser.active && (await verifyPassword(corps.password, siteUser.password))) {
        let relies = await db.gsppCompte.findMany({
          where: { siteUserId: siteUser.id, supprimeLe: null, ...(code ? { ecole: { code } } : {}) },
          include: { ecole: true },
        });
        if (!relies.length && code) {
          return fail("Ce compte du site n'est pas encore relié à cette école. Le directeur peut le relier dans Paramètres → Comptes en ligne.", 403);
        }
        if (!relies.length && corps.lister) return ok({ ecoles: [], trop: false });
        if (!relies.length && !valides.length && corps.demander && !corps.nouvelleEcole) {
          return fail("Aucune école n'est encore reliée à cet e-mail.", 409, { aucuneEcole: true });
        }
        if (!relies.length && !valides.length) {
          // Première connexion aux applis avec ce compte du site : son école est créée.
          const nomEcole = (siteUser.establishment || "").trim() || `École de ${siteUser.firstName} ${siteUser.lastName}`.trim();
          // Empreinte calculée AVANT de créer l'école : un échec ne laisse pas d'école vide.
          const passwordHash = await empreinteLogiciel(corps.password);
          // Une école vide laissée par un essai raté (avant la correction) est réutilisée.
          let ecole = await db.gsppEcole.findFirst({ where: { proprietaireId: siteUser.id, comptes: { none: {} } }, orderBy: { createdAt: "asc" } });
          if (!ecole) {
            let nouveauCode = nouveauCodeEcole(nomEcole);
            for (let i = 0; i < 5 && (await db.gsppEcole.findUnique({ where: { code: nouveauCode } })); i++) nouveauCode = nouveauCodeEcole(nomEcole);
            ecole = await db.gsppEcole.create({ data: { code: nouveauCode, nom: nomEcole, proprietaireId: siteUser.id } });
          }
          const cree = await db.gsppCompte.create({
            data: {
              ecoleId: ecole.id, localId: `site-${siteUser.id}`, username, siteUserId: siteUser.id,
              displayName: `${siteUser.firstName} ${siteUser.lastName}`.trim() || username,
              role: "primaryAdmin", isPrimary: true, active: true,
              passwordHash, modifieLe: new Date(),
            },
            include: { ecole: true },
          });
          await logAction("GSPP_ECOLE_DEPUIS_SITE", siteUser.id, `${ecole.code}`, ip);
          valides.push(cree); // empreinte toute neuve : inutile de la recalculer
          relies = [];
        }
        for (const r of relies) {
          if (valides.some((v) => v.id === r.id)) continue;
          // Mot de passe du site changé depuis : l'empreinte des applis est remise à jour.
          const aJour = await verifierEmpreinte(corps.password, r.passwordHash);
          valides.push(aJour ? r : await db.gsppCompte.update({
            where: { id: r.id },
            data: { passwordHash: await empreinteLogiciel(corps.password), modifieLe: new Date(), echecs: 0, bloqueJusqua: null },
            include: { ecole: true },
          }));
        }
        if (siteUser) await db.user.update({ where: { id: siteUser.id }, data: { lastLoginAt: new Date() } }).catch(() => {});
      }
    }

    if (!valides.length) {
      // Une connexion réussie dans une école ne compte pas comme une erreur pour les écoles homonymes.
      for (const c of rates) {
        const echecs = c.echecs + 1;
        await db.gsppCompte.update({
          where: { id: c.id },
          data: { echecs, bloqueJusqua: echecs >= MAX_ECHECS ? new Date(maintenant + BLOCAGE_MINUTES * 60_000) : null },
        });
      }
      if (trop && !code) {
        return fail("Beaucoup d'écoles utilisent cet identifiant : saisissez aussi le code de votre école.", 409, { codeEcoleRequis: true, trop: true });
      }
      const bloque = candidats.some((c) => c.bloqueJusqua && c.bloqueJusqua.getTime() > maintenant);
      return fail(bloque ? `Compte bloqué ${BLOCAGE_MINUTES} minutes après trop d'erreurs.` : REFUS, 401);
    }
    let compte = valides[0];
    if (valides.length > 1 || corps.lister) {
      const ecoles = await ecolesDuCompte(valides);
      if (corps.lister) return ok({ ecoles, trop });
      const pleines = ecoles.filter((e) => !e.vide);
      if (pleines.length !== 1) {
        return fail("Plusieurs écoles ont ce compte : saisissez aussi le code de votre école.", 409, { codeEcoleRequis: true, ecoles });
      }
      compte = valides.find((c) => c.ecole.code === pleines[0].codeEcole) || compte;
    }
    if (!compte.active) return fail("Ce compte a été désactivé par le directeur.", 403);
    await db.gsppCompte.update({ where: { id: compte.id }, data: { echecs: 0, bloqueJusqua: null } });

    const plateforme = detectDevicePlatform({ userAgent: req.headers.get("user-agent"), clientHeader: client, bodyPlatform: undefined }) ?? "PC";
    const jeton = await relierAppareil(compte, plateforme);
    await logAction("GSPP_COMPTE_CONNEXION", compte.siteUserId, `${compte.ecole.code}:${compte.username}:${plateforme}`, ip);
    return ok({
      codeEcole: compte.ecole.code,
      nomEcole: compte.ecole.nom,
      jeton,
      compteId: compte.localId,
      admin: estAdmin(compte.role),
      compteSite: !!compte.siteUserId,
      comptes: await comptesVisibles(compte),
    });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
