import type { GsppCompte } from "@prisma/client";
import { estAdmin } from "@/lib/gspp-comptes";

// Synchronisation par Internet (13/12/2026) : règles communes de la « boîte aux lettres ».
// Un paquet est envoyé en MORCEAUX (2 Mo environ chacun) : quelle que soit sa taille, il
// passe, et un morceau qui échoue est simplement renvoyé (même groupe + même partie = remplacé).
export const MORCEAU_MAX = 3_000_000; // caractères base64 par morceau
export const PARTIES_MAX = 2_000; // morceaux par paquet (≈ 4 Go : aucune limite pratique)
export const LOT_MAX = 12_000_000; // caractères renvoyés au plus par relevé
export const ATTENTE_MAX_ENSEIGNANT = 2_000; // morceaux non relevés par la direction
export const DUREE_JOURS = 30;

export const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function memeClasse(a: string | null | undefined, b: string | null | undefined) {
  return !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
}

// Ce qu'un compte peut relever : la direction reçoit les envois des enseignants,
// un enseignant reçoit seulement ce que la direction a déposé pour SA classe.
export function filtreBoite(moi: GsppCompte) {
  if (estAdmin(moi.role)) return { ecoleId: moi.ecoleId, sens: "versDirection" };
  return { ecoleId: moi.ecoleId, sens: "versEnseignant", classe: { equals: (moi.assignedClass || "\u0000").trim(), mode: "insensitive" as const } };
}
