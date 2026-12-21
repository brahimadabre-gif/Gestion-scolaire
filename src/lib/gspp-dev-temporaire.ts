// Comptes développeur temporaires (20/12/2026).
// Ticket = base64url(JSON) + "." + base64url(signature ECDSA P-256 / SHA-256).
// La clé privée (JWK) est le secret GSPP_DEV_CLE_PRIVEE du site ; la clé publique est dans les logiciels.
import { randomBytes } from "node:crypto";

export const DUREE_MIN = 1;            // minutes
export const DUREE_MAX = 7 * 24 * 60;  // 7 jours

const LETTRES = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // sans 0/O/1/I/L
function tirer(n: number, alphabet = LETTRES) {
  const o = randomBytes(n); let s = "";
  for (let i = 0; i < n; i++) s += alphabet[o[i] % alphabet.length];
  return s;
}
export function nouvelIdentifiant() { return "DEV-" + tirer(5); }
export function nouveauMotDePasse() {
  const a = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return `${tirer(4, a)}-${tirer(4, a)}-${tirer(4, a)}`;
}
export function estIdentifiantDev(u: string) { return /^DEV-[A-Z0-9]{4,8}$/.test(u); }

const b64url = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");

let cleCache: CryptoKey | null = null;
async function clePrivee(): Promise<CryptoKey> {
  if (cleCache) return cleCache;
  const brut = process.env.GSPP_DEV_CLE_PRIVEE;
  if (!brut) throw new Error("GSPP_DEV_CLE_PRIVEE manquante");
  const jwk = JSON.parse(brut);
  cleCache = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  return cleCache;
}
export function signatureDisponible() { return !!process.env.GSPP_DEV_CLE_PRIVEE; }

export async function signerTicket(contenu: { u: string; exp: number; dev: string; iat: number }) {
  const corps = b64url(new TextEncoder().encode(JSON.stringify({ v: 1, ...contenu })));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await clePrivee(), new TextEncoder().encode(corps));
  return corps + "." + b64url(sig);
}
