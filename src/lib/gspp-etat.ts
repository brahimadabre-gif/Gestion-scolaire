import { z } from "zod";
import { etatDeClasse } from "@/lib/gspp-etat-classe";

// Synchronisation du compte (19/12/2026) : « état de l'école » partagé par les appareils d'un compte.
// Logique pure, sans accès direct à la base : elle passe par un DepotEtat (Prisma en ligne,
// mémoire dans les tests : tests/gspp-etat.test.mjs). Le contenu des états n'est pas lu ici, sauf une fois
// pour préparer la classe d'un enseignant dont l'appareil est vide (gspp-etat-classe.ts, 23/12/2026).

export const MORCEAU_ETAT_MAX = 3_000_000; // caractères base64 par morceau
export const PARTIES_ETAT_MAX = 30; // ≈ 90 Mo compressés : très au-delà d'une école sans photos
export const REVISIONS_GARDEES = 10;
export const JOURS_GARDES = 14; // en plus : la dernière version de chaque jour (synchronisation automatique, 23/12/2026)
export const INCOMPLET_MINUTES = 60;
export const DEPOTS_PAR_HEURE = 60;
export const JOURNAL_JOURS = 30;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const groupeRe = /^[A-Za-z0-9_-]{8,40}$/;

export type CompteEtat = { id: string; ecoleId: string; role: string; assignedClass: string | null; displayName?: string | null; username: string };
export type Tete = { revision: number; groupe: string; total: number };
export type InfosGroupe = { perimetre: string; total: number; tailleBrute: number; eleves: number; classes: number; versionLogiciel: string | null; auteur: string; createdAt: Date; revision: number; deAppareilId: string };

export interface DepotEtat {
  tete(ecoleId: string, perimetre: string): Promise<Tete | null>;
  // Avance la tête seulement si elle est encore à « depuis » (0 = pas encore de tête). Rend true si réussi.
  avancerTete(ecoleId: string, perimetre: string, depuis: number, nouvelle: Tete): Promise<boolean>;
  infosGroupe(ecoleId: string, groupe: string): Promise<InfosGroupe | null>;
  morceauxRecus(ecoleId: string, groupe: string): Promise<number>;
  ecrireMorceau(m: {
    ecoleId: string; perimetre: string; groupe: string; partie: number; total: number; depuisRevision: number; contenu: string;
    tailleBrute: number; eleves: number; classes: number; versionLogiciel: string | null; deCompteId: string; deAppareilId: string; auteur: string;
  }): Promise<void>;
  lireMorceau(ecoleId: string, groupe: string, partie: number): Promise<string | null>;
  groupeDeRevision(ecoleId: string, perimetre: string, revision: number): Promise<string | null>;
  marquerRevision(ecoleId: string, groupe: string, revision: number): Promise<void>;
  supprimerGroupe(ecoleId: string, groupe: string): Promise<void>;
  purgerIncomplets(ecoleId: string, avant: Date): Promise<void>;
  purgerRevisions(ecoleId: string, perimetre: string, revisions: number[]): Promise<void>;
  historique(ecoleId: string, perimetre: string | null): Promise<InfosGroupe[]>;
  journal(e: { ecoleId: string; appareilId: string; action: string; revision?: number | null; taille?: number | null; resultat: string }): Promise<void>;
  compterJournal(appareilId: string, action: string, depuis: Date): Promise<number>;
  purgerJournal(ecoleId: string, avant: Date): Promise<void>;
}

const estAdmin = (role: string) => role === "primaryAdmin" || role === "directeur";

// Le périmètre vient TOUJOURS du compte sur le serveur, jamais de l'appareil.
export function perimetreDe(c: CompteEtat): string | null {
  if (estAdmin(c.role)) return "ecole";
  if (c.role !== "enseignant") return null;
  const classe = (c.assignedClass || "").trim();
  return classe ? "classe:" + classe : null;
}

const infosSchema = z.object({
  tailleBrute: z.number().int().min(0).max(2_000_000_000),
  eleves: z.number().int().min(0).max(1_000_000),
  classes: z.number().int().min(0).max(10_000),
  versionLogiciel: z.string().trim().max(30).optional(),
});
export const corpsEtatSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lire"), connue: z.number().int().min(0).optional(), vierge: z.boolean().optional() }),
  z.object({ action: z.literal("morceau"), revision: z.number().int().min(1), partie: z.number().int().min(0).max(PARTIES_ETAT_MAX - 1) }),
  z.object({
    action: z.literal("deposer"),
    groupe: z.string().regex(groupeRe),
    partie: z.number().int().min(0).max(PARTIES_ETAT_MAX - 1),
    total: z.number().int().min(1).max(PARTIES_ETAT_MAX),
    depuisRevision: z.number().int().min(0),
    contenu: z.string().min(4).max(MORCEAU_ETAT_MAX),
    auteur: z.string().trim().max(120).optional(),
    infos: infosSchema,
  }),
  z.object({ action: z.literal("historique") }),
]);
export type CorpsEtat = z.infer<typeof corpsEtatSchema>;

export type Reponse = { ok: true; donnees: Record<string, unknown> } | { ok: false; statut: number; message: string; extra?: Record<string, unknown> };
const reussi = (donnees: Record<string, unknown>): Reponse => ({ ok: true, donnees });
const refus = (statut: number, message: string, extra?: Record<string, unknown>): Reponse => ({ ok: false, statut, message, extra });

const vue = (i: InfosGroupe) => ({
  revision: i.revision, perimetre: i.perimetre, total: i.total, tailleBrute: i.tailleBrute, eleves: i.eleves, classes: i.classes,
  versionLogiciel: i.versionLogiciel, auteur: i.auteur, date: i.createdAt,
});

// Gardées : les 10 dernières, puis la dernière de chaque jour pendant 14 jours.
export function revisionsAPurger(liste: { revision: number; createdAt: Date }[], maintenant: Date): number[] {
  const limite = maintenant.getTime() - JOURS_GARDES * 86400e3;
  const jours = new Set<string>();
  return [...liste].sort((a, b) => b.revision - a.revision).filter((r, i) => {
    const jour = r.createdAt.toISOString().slice(0, 10);
    const derniereDuJour = !jours.has(jour);
    jours.add(jour);
    return !(i < REVISIONS_GARDEES || (derniereDuJour && r.createdAt.getTime() >= limite));
  }).map((r) => r.revision);
}

// Enseignant sur un appareil VIDE, dont la classe n'a jamais été envoyée sous son compte : elle est tirée du
// dernier état de la direction. Une classe déjà en ligne n'est jamais remplacée.
async function preparerClasse(depot: DepotEtat, moi: CompteEtat, appareilId: string, perimetre: string): Promise<void> {
  const ecole = await depot.tete(moi.ecoleId, "ecole");
  if (!ecole) return;
  const infos = await depot.infosGroupe(moi.ecoleId, ecole.groupe);
  let source = "";
  for (let p = 0; p < ecole.total; p++) {
    const m = await depot.lireMorceau(moi.ecoleId, ecole.groupe, p);
    if (m === null) return;
    source += m;
  }
  const e = await etatDeClasse(source, perimetre.slice("classe:".length));
  if (!e) return;
  const total = Math.ceil(e.contenu.length / MORCEAU_ETAT_MAX), groupe = "classe_" + crypto.randomUUID().replace(/-/g, "");
  for (let partie = 0; partie < total; partie++) {
    await depot.ecrireMorceau({
      ecoleId: moi.ecoleId, perimetre, groupe, partie, total, depuisRevision: 0,
      contenu: e.contenu.slice(partie * MORCEAU_ETAT_MAX, (partie + 1) * MORCEAU_ETAT_MAX),
      tailleBrute: e.tailleBrute, eleves: e.eleves, classes: 1, versionLogiciel: infos?.versionLogiciel || null,
      deCompteId: moi.id, deAppareilId: appareilId, auteur: infos?.auteur || "Direction",
    });
  }
  // Deux appareils neufs en même temps : un seul crée la version 1, l'autre la lira.
  if (await depot.avancerTete(moi.ecoleId, perimetre, 0, { revision: 1, groupe, total })) await depot.marquerRevision(moi.ecoleId, groupe, 1);
  else await depot.supprimerGroupe(moi.ecoleId, groupe);
}

export async function traiterEtat(depot: DepotEtat, moi: CompteEtat, appareilId: string, corps: CorpsEtat, maintenant = new Date()): Promise<Reponse> {
  const perimetre = perimetreDe(moi);
  if (!perimetre) return refus(403, "Ce compte n'a pas de classe attribuée : la synchronisation n'est pas possible.");
  const ecoleId = moi.ecoleId;

  // « ecole » : identifiant fixe de l'école (le code école peut changer une fois, quand l'école reçoit son nom).
  if (corps.action === "lire") {
    let t = await depot.tete(ecoleId, perimetre);
    if (!t && corps.vierge && perimetre !== "ecole") {
      // Un échec ici ne bloque pas l'enseignant : il voit « rien en ligne », comme avant.
      try { await preparerClasse(depot, moi, appareilId, perimetre); t = await depot.tete(ecoleId, perimetre); }
      catch (e) { console.error("Préparation de la classe impossible :", e instanceof Error ? e.message : e); }
    }
    if (!t) return reussi({ perimetre, ecole: ecoleId, revision: 0, vide: true });
    const infos = await depot.infosGroupe(ecoleId, t.groupe);
    // Réparation : tête avancée mais morceaux pas encore marqués (coupure entre les deux écritures).
    if (infos && infos.revision !== t.revision) await depot.marquerRevision(ecoleId, t.groupe, t.revision);
    if (corps.connue === t.revision) return reussi({ perimetre, ecole: ecoleId, revision: t.revision, aJour: true });
    return reussi({ ...(infos ? vue({ ...infos, revision: t.revision }) : { total: t.total }), perimetre, ecole: ecoleId, revision: t.revision, aJour: false });
  }

  if (corps.action === "morceau") {
    const t = await depot.tete(ecoleId, perimetre);
    if (!t) return refus(404, "Aucun état en ligne.");
    const groupe = corps.revision === t.revision ? t.groupe : await depot.groupeDeRevision(ecoleId, perimetre, corps.revision);
    if (!groupe) return refus(404, "Cette version n'est plus gardée en ligne.");
    const contenu = await depot.lireMorceau(ecoleId, groupe, corps.partie);
    if (contenu === null) return refus(404, "Morceau introuvable.");
    return reussi({ revision: corps.revision, partie: corps.partie, contenu });
  }

  if (corps.action === "historique") {
    const liste = await depot.historique(ecoleId, estAdmin(moi.role) ? null : perimetre);
    return reussi({ perimetre, revisions: liste.sort((a, b) => b.revision - a.revision).map(vue), gardees: REVISIONS_GARDEES });
  }

  // ===== deposer =====
  if (corps.partie >= corps.total) return refus(400, "Morceau hors de l'envoi.");
  if (!BASE64.test(corps.contenu)) return refus(400, "Envoi illisible.");
  const existant = await depot.infosGroupe(ecoleId, corps.groupe);
  // Morceau renvoyé après une coupure alors que le dépôt avait été accepté : réponse identique, sans rien réécrire.
  if (existant && existant.revision > 0 && existant.deAppareilId === appareilId && existant.perimetre === perimetre) {
    return reussi({ partie: corps.partie, recus: existant.total, complete: true, revision: existant.revision, perimetre, dejaRecu: true });
  }
  // Un groupe appartient à l'appareil qui l'a commencé, dans son périmètre, et n'est jamais réécrit une fois accepté.
  if (existant && (existant.deAppareilId !== appareilId || existant.perimetre !== perimetre || existant.revision > 0)) return refus(409, "Groupe déjà utilisé.");
  const t0 = await depot.tete(ecoleId, perimetre);
  const actuelle = t0 ? t0.revision : 0;
  const rafraichir = async () => {
    await depot.supprimerGroupe(ecoleId, corps.groupe);
    await depot.journal({ ecoleId, appareilId, action: "depot", revision: actuelle, resultat: "rafraichir" });
    return refus(409, "Une version plus récente est en ligne : récupérez-la d'abord.", { rafraichir: true, revision: actuelle });
  };
  if (corps.depuisRevision !== actuelle) return rafraichir();
  if (corps.partie === 0) {
    const n = await depot.compterJournal(appareilId, "depot", new Date(maintenant.getTime() - 3600e3));
    if (n >= DEPOTS_PAR_HEURE) return refus(429, "Trop de synchronisations en une heure. Réessayez plus tard.");
    await depot.purgerIncomplets(ecoleId, new Date(maintenant.getTime() - INCOMPLET_MINUTES * 60e3));
  }
  await depot.ecrireMorceau({
    ecoleId, perimetre, groupe: corps.groupe, partie: corps.partie, total: corps.total, depuisRevision: corps.depuisRevision,
    contenu: corps.contenu, tailleBrute: corps.infos.tailleBrute, eleves: corps.infos.eleves, classes: corps.infos.classes,
    versionLogiciel: corps.infos.versionLogiciel || null, deCompteId: moi.id, deAppareilId: appareilId,
    auteur: (corps.auteur || moi.displayName || moi.username).slice(0, 120),
  });
  const recus = await depot.morceauxRecus(ecoleId, corps.groupe);
  if (recus < corps.total) return reussi({ partie: corps.partie, recus, complete: false });

  // Dernier morceau : la révision n'avance que si personne n'a déposé entre-temps.
  const nouvelle = actuelle + 1;
  if (!(await depot.avancerTete(ecoleId, perimetre, actuelle, { revision: nouvelle, groupe: corps.groupe, total: corps.total }))) return rafraichir();
  await depot.marquerRevision(ecoleId, corps.groupe, nouvelle);
  if (nouvelle > REVISIONS_GARDEES) {
    const vieilles = revisionsAPurger(await depot.historique(ecoleId, perimetre), maintenant);
    if (vieilles.length) await depot.purgerRevisions(ecoleId, perimetre, vieilles);
  }
  await depot.journal({ ecoleId, appareilId, action: "depot", revision: nouvelle, taille: corps.contenu.length, resultat: "ok" });
  await depot.purgerJournal(ecoleId, new Date(maintenant.getTime() - JOURNAL_JOURS * 86400e3));
  return reussi({ partie: corps.partie, recus, complete: true, revision: nouvelle, perimetre });
}
