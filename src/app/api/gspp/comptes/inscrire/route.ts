import { z } from "zod";
import { db } from "@/lib/db";
import { fail, getClientIp, handle, logAction, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { detectDevicePlatform } from "@/lib/license-platform";
import {
  compteSchema, enregistrerCompte, estAdmin, normaliserIdentifiant, nouveauCodeEcole,
  relierAppareil, roleAccepte, verifierEmpreinte, comptesVisibles,
} from "@/lib/gspp-comptes";

// POST /api/gspp/comptes/inscrire — met l'école et ses comptes en ligne (première fois).
// Appelé par le PC du directeur. Corps :
// { ecole: { nom, ville? }, comptes: [comptes du logiciel], admin: { username, password? } }
// Le mot de passe de l'administrateur, s'il est envoyé, prouve qu'il est bien le titulaire du compte
// (vérifié contre l'empreinte envoyée) ; il n'est pas stocké.
// Réponse : { codeEcole, jeton, comptes }.
const corpsSchema = z.object({
  ecole: z.object({ nom: z.string().trim().min(2).max(160), ville: z.string().trim().max(120).nullish() }),
  comptes: z.array(compteSchema).min(1).max(300),
  admin: z.object({ username: z.string().trim().min(1).max(80), password: z.string().min(1).max(200).nullish() }),
});

// Même numéro de compte, ou même identifiant avec la même empreinte de mot de passe.
async function dejaEnLigne(comptes: z.infer<typeof compteSchema>[]) {
  const trouves = await db.gsppCompte.findMany({
    where: { OR: [{ localId: { in: comptes.map((c) => c.id) } }, { username: { in: comptes.map((c) => normaliserIdentifiant(c.username)) } }] },
    select: { localId: true, username: true, passwordHash: true },
  });
  return trouves.some((t) => comptes.some((c) =>
    c.id === t.localId ||
    (normaliserIdentifiant(c.username) === t.username && (t.passwordHash as { hash?: string } | null)?.hash === c.passwordHash.hash)));
}

// Un compte en ligne (d'une école quelconque) porte-t-il déjà cet identifiant ?
async function identifiantConnu(username: string) {
  return !!(await db.gsppCompte.findFirst({ where: { username, supprimeLe: null }, select: { id: true } }));
}

export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const ip = getClientIp(req);
    const rl = rateLimit(`gsppinscr:${ip}`, 10, 60 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de demandes. Réessayez plus tard.", 429);

    const corps = corpsSchema.parse(await req.json().catch(() => ({})));
    const comptes = corps.comptes.filter((c) => roleAccepte(c.role));
    const idAdmin = normaliserIdentifiant(corps.admin.username);
    const admin = comptes.find((c) => normaliserIdentifiant(c.username) === idAdmin);
    // (21/12/2026) Ou l'enseignant seul : premier compte de l'appareil (isPrimary), unique compte envoyé.
    const enseignantSeul = !!admin && admin.role === "enseignant" && admin.isPrimary === true && comptes.length === 1;
    if (!admin || !(estAdmin(admin.role) || enseignantSeul) || admin.active === false) return fail("Seul un compte administrateur peut inscrire l'école.", 403);
    // (23/12/2026) Sans mot de passe : mise en ligne automatique d'une école NOUVELLE seulement.
    // Si un des comptes envoyés est déjà en ligne, il faut se connecter avec le mot de passe.
    if (corps.admin.password) {
      if (!(await verifierEmpreinte(corps.admin.password, admin.passwordHash))) return fail("Mot de passe incorrect.", 401);
    } else if (await dejaEnLigne(comptes)) {
      return fail("Ce compte est déjà en ligne : confirmez votre mot de passe.", 409, { dejaEnLigne: true });
    } else if (await identifiantConnu(idAdmin)) {
      // (02/01/2027) Compte recréé sans Internet sur un autre appareil : même identifiant, mais ni le même
      // numéro ni la même empreinte. Sans mot de passe, on ne sait pas si c'est la même personne : on le
      // demande, au lieu de créer une école en double. Une école vraiment nouvelle est inscrite juste après.
      return fail("Confirmez votre mot de passe pour retrouver votre école ou la mettre en ligne.", 409, { dejaEnLigne: true, confirmer: true });
    }

    // Identifiants en double dans l'envoi : refusés tout de suite.
    const vus = new Set<string>();
    for (const c of comptes) {
      const u = normaliserIdentifiant(c.username);
      if (vus.has(u)) return fail(`Identifiant en double : ${c.username}`, 409);
      vus.add(u);
    }

    let code = nouveauCodeEcole(corps.ecole.nom);
    for (let i = 0; i < 5 && (await db.gsppEcole.findUnique({ where: { code } })); i++) code = nouveauCodeEcole(corps.ecole.nom);
    const ecole = await db.gsppEcole.create({ data: { code, nom: corps.ecole.nom, ville: corps.ecole.ville || null } });

    let compteAdmin: Awaited<ReturnType<typeof enregistrerCompte>>["compte"] | null = null;
    for (const c of comptes) {
      const r = await enregistrerCompte(ecole.id, c);
      if (c.id === admin.id) compteAdmin = r.compte;
    }
    if (!compteAdmin) return fail("Inscription impossible.", 500);

    const plateforme = detectDevicePlatform({ userAgent: req.headers.get("user-agent"), clientHeader: client, bodyPlatform: undefined }) ?? "PC";
    const jeton = await relierAppareil(compteAdmin, plateforme);
    await logAction("GSPP_ECOLE_INSCRITE", null, `${ecole.code}:${comptes.length} comptes`, ip);
    return ok({ codeEcole: ecole.code, nomEcole: ecole.nom, jeton, comptes: await comptesVisibles(compteAdmin) });
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
