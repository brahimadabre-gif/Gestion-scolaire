import { fail, getClientIp, handle, ok, rateLimit, withPublicLicenseCors } from "@/lib/api-helpers";
import { appareilDepuisJeton } from "@/lib/gspp-comptes";
import { corpsEtatSchema, traiterEtat } from "@/lib/gspp-etat";
import { depotPrisma } from "@/lib/gspp-etat-prisma";

// POST /api/gspp/comptes/etat — synchronisation du compte entre ses appareils (19/12/2026).
// En-tête x-gspp-jeton. Direction : état « ecole » ; enseignant : état de SA classe (déduite du compte).
// Actions :
// - lire       : { connue?, vierge? } — dernière révision (ou « à jour ») et ses informations ;
// - morceau    : { revision, partie } — un morceau d'une révision gardée ;
// - deposer    : { groupe, partie, total, depuisRevision, contenu, infos } — au dernier morceau, la
//                révision avance seulement si personne n'a déposé depuis « depuisRevision » ;
//                sinon 409 { rafraichir: true } : l'appareil relit, fusionne, puis redépose ;
// - historique : les révisions gardées (10 par périmètre).
export async function POST(req: Request) {
  return withPublicLicenseCors(await handle(async () => {
    const client = req.headers.get("x-gspp-client");
    if (client !== "desktop" && client !== "android") return fail("Client inconnu.", 401);
    const rl = rateLimit(`gsppetat:${getClientIp(req)}`, 1200, 15 * 60 * 1000);
    if (!rl.allowed) return fail("Trop de demandes. Réessayez plus tard.", 429);

    const appareil = await appareilDepuisJeton(req);
    if (!appareil) return fail("Appareil non reconnu : reconnectez-vous avec votre compte.", 401, { jetonInvalide: true });
    const moi = appareil.compte;
    if (moi.supprimeLe || !moi.active) return fail("Compte désactivé par la direction.", 403);

    const corps = corpsEtatSchema.parse(await req.json().catch(() => ({})));
    const r = await traiterEtat(depotPrisma, moi, appareil.id, corps);
    return r.ok ? ok(r.donnees) : fail(r.message, r.statut, r.extra);
  }));
}

export function OPTIONS() {
  return withPublicLicenseCors(new Response(null, { status: 204 }));
}
