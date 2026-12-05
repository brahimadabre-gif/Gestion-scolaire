import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { verifyPassword } from "@/lib/auth";
import {
  appareilDepuisJeton, compteSchema, comptesVisibles, empreinteLogiciel, enregistrerCompte, estAdmin, nouveauCodeEcole, roleAccepte,
} from "@/lib/gspp-comptes";

// POST /api/gspp/comptes/synchroniser — envoie les changements du PC et reçoit
// les comptes à jour. En-tête x-gspp-jeton (donné par /inscrire ou /connexion).
// Corps : { comptes?: [comptes modifiés], supprimes?: [{ id, updatedAt }] }
// - administrateur : peut créer, modifier, désactiver et supprimer tous les comptes de l'école ;
// - enseignant : peut seulement mettre à jour son propre mot de passe et son nom.
// Réponse : { codeEcole, nomEcole, comptes, conflits }.
const corpsSchema = z.object({
  comptes: z.array(compteSchema).max(300).optional(),
  supprimes: z.array(z.object({ id: z.string().min(1).max(100), updatedAt: z.string().max(40).nullish() })).max(300).optional(),
  ecole: z.object({ nom: z.string().trim().min(2).max(160), ville: z.string().trim().max(120).nullish() }).optional(),
  // Relier un compte du site (e-mail + mot de passe du site) à cette école, comme administrateur.
  relierCompteSite: z.object({ email: z.string().trim().max(160), password: z.string().min(1).max(200) }).optional(),
});

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const rl = rateLimit(`gsppsync:${getClientIp(req)}`, 120, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de requêtes. Réessayez plus tard.", 429);

    const appareil = await appareilDepuisJeton(req);
    if (!appareil) return fail("Appareil non reconnu : reconnectez-vous avec votre compte.", 401, { jetonInvalide: true });
    let moi = appareil.compte;
    if (moi.supprimeLe || !moi.active) {
      return ok({ codeEcole: appareil.ecole.code, nomEcole: appareil.ecole.nom, comptes: await comptesVisibles(moi), conflits: [], compteDesactive: true });
    }

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const conflits: string[] = [];
    const admin = estAdmin(moi.role);

    for (const c of corps.comptes ?? []) {
      if (!roleAccepte(c.role)) continue;
      if (!admin) {
        // Enseignant : seulement son propre compte, sans changer son rôle, sa classe ni son état.
        if (c.id !== moi.localId) continue;
        c.role = moi.role; c.assignedClass = moi.assignedClass; c.active = moi.active; c.isPrimary = moi.isPrimary;
        c.username = moi.username;
      } else if (c.id === moi.localId && !estAdmin(c.role)) {
        // Un administrateur ne peut pas se retirer ses propres droits depuis un PC.
        c.role = moi.role;
      }
      const r = await enregistrerCompte(appareil.ecoleId, c);
      if (r.etat === "conflit") conflits.push(c.username);
      if (r.compte.id === moi.id) moi = r.compte;
    }

    let ecole = appareil.ecole;
    if (admin && corps.ecole && (corps.ecole.nom !== ecole.nom || (corps.ecole.ville || null) !== ecole.ville)) {
      // Le nom de l'école change avec celui du logiciel ; le code école, lui, ne change jamais.
      // Exception : une école mise en ligne avant d'avoir un nom (code « ECOLE-… ») reçoit une fois un code à son nom.
      let code = ecole.code;
      if (code.startsWith("ECOLE-")) {
        const essai = nouveauCodeEcole(corps.ecole.nom);
        if (!essai.startsWith("ECOLE-") && !(await db.gsppEcole.findUnique({ where: { code: essai } }))) code = essai;
      }
      ecole = await db.gsppEcole.update({ where: { id: ecole.id }, data: { nom: corps.ecole.nom, ville: corps.ecole.ville || null, code } });
    }

    let compteSiteRelie: string | null = null;
    if (corps.relierCompteSite) {
      if (!admin) return fail("Seul un administrateur peut relier un compte du site.", 403);
      const email = corps.relierCompteSite.email.toLowerCase();
      const siteUser = await db.user.findUnique({ where: { email } });
      if (!siteUser || !siteUser.active || !(await verifyPassword(corps.relierCompteSite.password, siteUser.password))) {
        return fail("E-mail ou mot de passe du site incorrect.", 401);
      }
      const deja = await db.gsppCompte.findFirst({ where: { ecoleId: appareil.ecoleId, OR: [{ siteUserId: siteUser.id }, { username: email }], supprimeLe: null } });
      if (deja && deja.siteUserId === siteUser.id) return fail("Ce compte du site est déjà relié à l'école.", 409);
      if (deja) return fail("Un compte de l'école utilise déjà cet e-mail comme identifiant.", 409);
      await db.gsppCompte.upsert({
        where: { ecoleId_localId: { ecoleId: appareil.ecoleId, localId: `site-${siteUser.id}` } },
        update: { supprimeLe: null, active: true, username: email, passwordHash: await empreinteLogiciel(corps.relierCompteSite.password), modifieLe: new Date() },
        create: {
          ecoleId: appareil.ecoleId, localId: `site-${siteUser.id}`, username: email, siteUserId: siteUser.id,
          displayName: `${siteUser.firstName} ${siteUser.lastName}`.trim() || email,
          role: "primaryAdmin", isPrimary: false, active: true,
          passwordHash: await empreinteLogiciel(corps.relierCompteSite.password), modifieLe: new Date(),
        },
      });
      if (!ecole.proprietaireId) ecole = await db.gsppEcole.update({ where: { id: ecole.id }, data: { proprietaireId: siteUser.id } });
      compteSiteRelie = email;
    }

    if (admin) {
      for (const s of corps.supprimes ?? []) {
        if (s.id === moi.localId) continue;
        const cible = await db.gsppCompte.findUnique({ where: { ecoleId_localId: { ecoleId: appareil.ecoleId, localId: s.id } } });
        if (!cible || cible.supprimeLe) continue;
        const quand = Date.parse(s.updatedAt || "");
        if (Number.isFinite(quand) && cible.modifieLe.getTime() > quand) continue;
        await db.gsppCompte.update({ where: { id: cible.id }, data: { supprimeLe: new Date(), active: false, modifieLe: new Date() } });
        await db.gsppAppareil.updateMany({ where: { compteId: cible.id, revoqueLe: null }, data: { revoqueLe: new Date() } });
      }
    }

    return ok({ codeEcole: ecole.code, nomEcole: ecole.nom, comptes: await comptesVisibles(moi), conflits, compteSiteRelie });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
