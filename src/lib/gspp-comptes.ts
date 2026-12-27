import "server-only";
import { pbkdf2, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { pbkdf2Sha256Js } from "@/lib/pbkdf2-js";
import { z } from "zod";
import { db } from "@/lib/db";
import type { GsppCompte } from "@prisma/client";

// ── Comptes GSPP en ligne ────────────────────────────────────
// Le logiciel garde ses comptes en local (empreinte PBKDF2-SHA256, 210 000 tours).
// Le site garde une copie de ces comptes, rattachés à une école, pour qu'un
// compte puisse se reconnecter sur un autre PC. Le mot de passe en clair ne
// sert qu'à la vérification au moment de la connexion ; il n'est jamais stocké.

export const ROLES_ADMIN = ["primaryAdmin", "directeur"] as const;
export const ROLES_AUTORISES = ["primaryAdmin", "directeur", "enseignant"] as const;
export const MAX_ECHECS = 5;
export const BLOCAGE_MINUTES = 15;
const ITERATIONS_MIN = 100_000;
const ITERATIONS_MAX = 600_000;

export const empreinteSchema = z.object({
  salt: z.string().min(8).max(200),
  hash: z.string().min(16).max(200),
  iterations: z.number().int().min(ITERATIONS_MIN).max(ITERATIONS_MAX),
});

export const compteSchema = z.object({
  id: z.string().min(1).max(100),
  username: z.string().trim().min(1).max(80),
  displayName: z.string().trim().min(1).max(160),
  role: z.string().max(40),
  assignedClass: z.string().max(80).nullish(),
  isPrimary: z.boolean().optional(),
  active: z.boolean().optional(),
  passwordHash: empreinteSchema,
  createdAt: z.string().max(40).nullish(),
  updatedAt: z.string().max(40).nullish(),
});
export type CompteLogiciel = z.infer<typeof compteSchema>;

export function estAdmin(role: string) {
  return (ROLES_ADMIN as readonly string[]).includes(role);
}
export function roleAccepte(role: string) {
  return (ROLES_AUTORISES as readonly string[]).includes(role);
}
export function normaliserIdentifiant(u: string) {
  return u.trim().toLowerCase();
}

// Cloudflare refuse le calcul natif au-delà de 100 000 tours : au-delà, calcul en JavaScript pur.
const TOURS_NATIFS_MAX = 100_000;
export const TOURS_LOGICIEL = 210_000; // valeur fixe du logiciel (hashSecret)

function deriver(motDePasse: string, sel: Buffer, tours: number): Promise<Buffer> {
  const enJs = () => Buffer.from(pbkdf2Sha256Js(motDePasse, new Uint8Array(sel), tours));
  if (tours > TOURS_NATIFS_MAX) return Promise.resolve(enJs());
  return new Promise((resolve) => {
    try {
      pbkdf2(motDePasse, sel, tours, 32, "sha256", (err, cle) => resolve(err ? enJs() : cle));
    } catch {
      resolve(enJs());
    }
  });
}

// Vérifie un mot de passe contre l'empreinte du logiciel (même calcul que verifySecret).
export async function verifierEmpreinte(motDePasse: string, empreinte: unknown): Promise<boolean> {
  const e = empreinteSchema.safeParse(empreinte);
  if (!e.success || !motDePasse) return false;
  const sel = Buffer.from(e.data.salt, "base64");
  const attendu = Buffer.from(e.data.hash, "base64");
  if (attendu.length !== 32) return false;
  const cle = await deriver(motDePasse, sel, e.data.iterations);
  return cle.length === attendu.length && timingSafeEqual(cle, attendu);
}

// Empreinte au format du logiciel (pour un compte du site utilisé dans les applis).
export async function empreinteLogiciel(motDePasse: string): Promise<{ salt: string; hash: string; iterations: number }> {
  const sel = randomBytes(16);
  const cle = await deriver(motDePasse, sel, TOURS_LOGICIEL);
  return { salt: sel.toString("base64"), hash: cle.toString("base64"), iterations: TOURS_LOGICIEL };
}

// Après un changement de mot de passe sur le site : les comptes des applis reliés suivent.
export async function suivreMotDePasseSite(siteUserId: string, nouveau: string) {
  const relies = await db.gsppCompte.findMany({ where: { siteUserId, supprimeLe: null }, select: { id: true } });
  if (!relies.length) return;
  const passwordHash = await empreinteLogiciel(nouveau);
  await db.gsppCompte.updateMany({ where: { siteUserId, supprimeLe: null }, data: { passwordHash, modifieLe: new Date(), echecs: 0, bloqueJusqua: null } });
}

// Code école lisible, sans lettres ambiguës (0/O, 1/I/L).
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function nouveauCodeEcole(nom: string) {
  const PETITS_MOTS = new Set(["EPP", "EPV", "EP", "ECOLE", "GROUPE", "SCOLAIRE", "GS", "PRIMAIRE", "PUBLIQUE", "PRIVEE", "LES", "LA", "LE", "L", "DE", "DES", "DU", "D", "ET"]);
  const mots = nom
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean);
  const utiles = mots.filter((m) => !PETITS_MOTS.has(m));
  const base = (utiles.length ? utiles : mots).join("").slice(0, 8) || "ECOLE";
  const octets = randomBytes(4);
  const suffixe = Array.from(octets, (o) => ALPHABET[o % ALPHABET.length]).join("");
  return `${base}-${suffixe}`;
}

export function nouveauJeton() {
  return randomBytes(32).toString("base64url");
}
export function empreinteJeton(jeton: string) {
  return createHash("sha256").update(jeton).digest("hex");
}

// Date de modification annoncée par le logiciel (jamais dans le futur).
export function dateModif(c: CompteLogiciel) {
  const t = Date.parse(c.updatedAt || c.createdAt || "");
  const maintenant = Date.now();
  return new Date(Number.isFinite(t) && t <= maintenant + 5 * 60_000 ? Math.min(t, maintenant) : maintenant);
}

// Format renvoyé au logiciel : la forme de ses propres comptes.
export function versLogiciel(c: GsppCompte) {
  return {
    id: c.localId,
    username: c.username,
    displayName: c.displayName,
    role: c.role,
    assignedClass: c.assignedClass,
    isPrimary: c.isPrimary,
    active: c.active && !c.supprimeLe,
    deleted: !!c.supprimeLe,
    passwordHash: c.passwordHash,
    updatedAt: c.modifieLe.toISOString(),
  };
}

// (23/12/2026) Écoles d'un compte dont le mot de passe vient d'être vérifié : nombre d'élèves en ligne et date,
// pour retrouver la bonne école sur un autre appareil. « vide » : rien n'a jamais été envoyé.
export async function ecolesDuCompte(comptes: (GsppCompte & { ecole: { code: string; nom: string } })[]) {
  const ids = [...new Set(comptes.map((c) => c.ecoleId))];
  const [tetes, sauvegardes, envois] = await Promise.all([
    db.gsppEtatTete.findMany({ where: { ecoleId: { in: ids } }, select: { ecoleId: true, perimetre: true, groupe: true } }),
    db.gsppSauvegarde.findMany({ where: { ecoleId: { in: ids } }, distinct: ["ecoleId"], select: { ecoleId: true } }),
    db.gsppEnvoi.findMany({ where: { ecoleId: { in: ids } }, distinct: ["ecoleId"], select: { ecoleId: true } }),
  ]);
  const etats = tetes.length
    ? await db.gsppEtat.findMany({ where: { partie: 0, OR: tetes.map((t) => ({ ecoleId: t.ecoleId, groupe: t.groupe })) }, select: { ecoleId: true, perimetre: true, eleves: true, createdAt: true } })
    : [];
  return comptes.map((c) => {
    // Un enseignant ne voit que le nombre d'élèves de sa classe.
    const classe = `classe:${c.assignedClass || ""}`;
    const siens = etats.filter((e) => e.ecoleId === c.ecoleId && (estAdmin(c.role) || e.perimetre === classe));
    const eleves = siens.reduce((n, e) => Math.max(n, e.eleves), 0);
    const dates = siens.map((e) => e.createdAt.getTime());
    return {
      codeEcole: c.ecole.code,
      nomEcole: c.ecole.nom,
      eleves,
      date: dates.length ? new Date(Math.max(...dates)).toISOString() : null,
      vide: !etats.some((e) => e.ecoleId === c.ecoleId && e.eleves > 0) && ![...sauvegardes, ...envois].some((x) => x.ecoleId === c.ecoleId),
    };
  }).sort((a, b) => Number(a.vide) - Number(b.vide) || b.eleves - a.eleves);
}

// Comptes visibles par un appareil : tous pour un administrateur, le sien pour un enseignant.
export async function comptesVisibles(compte: GsppCompte) {
  if (estAdmin(compte.role) && compte.active && !compte.supprimeLe) {
    const tous = await db.gsppCompte.findMany({ where: { ecoleId: compte.ecoleId }, orderBy: { createdAt: "asc" } });
    return tous.map(versLogiciel);
  }
  return [versLogiciel(compte)];
}

// Écrit (ou met à jour) un compte du logiciel. La version la plus récente gagne.
export async function enregistrerCompte(ecoleId: string, c: CompteLogiciel) {
  const username = normaliserIdentifiant(c.username);
  const modifieLe = dateModif(c);
  const donnees = {
    username,
    displayName: c.displayName,
    role: c.role,
    assignedClass: c.role === "enseignant" ? c.assignedClass ?? null : null,
    isPrimary: !!c.isPrimary,
    active: c.active !== false,
    passwordHash: c.passwordHash,
    modifieLe,
    supprimeLe: null,
  };
  const existant = await db.gsppCompte.findUnique({ where: { ecoleId_localId: { ecoleId, localId: c.id } } });
  if (existant) {
    if (existant.modifieLe.getTime() > modifieLe.getTime()) return { etat: "ignore" as const, compte: existant };
    // Un nouvel identifiant ne doit pas prendre celui d'un autre compte de l'école.
    if (existant.username !== username) {
      const pris = await db.gsppCompte.findUnique({ where: { ecoleId_username: { ecoleId, username } } });
      if (pris && pris.id !== existant.id) return { etat: "conflit" as const, compte: existant };
    }
    const compte = await db.gsppCompte.update({ where: { id: existant.id }, data: donnees });
    return { etat: "maj" as const, compte };
  }
  const pris = await db.gsppCompte.findUnique({ where: { ecoleId_username: { ecoleId, username } } });
  if (pris) return { etat: "conflit" as const, compte: pris };
  const compte = await db.gsppCompte.create({ data: { ecoleId, localId: c.id, ...donnees } });
  return { etat: "cree" as const, compte };
}

// Donne un jeton d'appareil à un compte (renvoyé une seule fois au logiciel).
export async function relierAppareil(compte: GsppCompte, plateforme: string) {
  const jeton = nouveauJeton();
  await db.gsppAppareil.create({
    data: { ecoleId: compte.ecoleId, compteId: compte.id, jetonHash: empreinteJeton(jeton), plateforme },
  });
  return jeton;
}

// Retrouve l'appareil et son compte à partir du jeton (en-tête x-gspp-jeton).
export async function appareilDepuisJeton(req: Request) {
  const jeton = (req.headers.get("x-gspp-jeton") || "").trim();
  if (jeton.length < 30 || jeton.length > 100) return null;
  const appareil = await db.gsppAppareil.findUnique({
    where: { jetonHash: empreinteJeton(jeton) },
    include: { compte: true, ecole: true },
  });
  if (!appareil || appareil.revoqueLe) return null;
  await db.gsppAppareil.update({ where: { id: appareil.id }, data: { vuLe: new Date() } }).catch(() => {});
  return appareil;
}
