// Premier remplissage d'un enseignant (23/12/2026). Sur l'ordinateur de l'école, tout est envoyé sous le
// compte de la direction : la classe n'existe alors que dans l'état « ecole », et l'enseignant trouvait son
// téléphone neuf vide. Le site en tire SA classe, une seule fois. Liste blanche : tout ce qui n'est pas
// nommé ici reste réservé à la direction (autres classes, caisse, archives, dossiers et contacts des
// collègues, anciens élèves, signature du directeur).
const ETAT_BRUT_MAX = 60_000_000; // caractères : au-delà, on ne prépare rien (mémoire du serveur)
const COMMUNES = new Set(["levels", "levelTypes", "subjects", "compositions", "exceptionThresholds", "pedagogie",
  "effectifsAgeConfig", "schoolCalendar", "holidays", "dossierIndivDocTypes", "teacherDossierDocTypes"]);

type Element = { k: string; x?: number; v?: unknown };
type Etat = { format?: string; elements?: Element[] } & Record<string, unknown>;

async function passer(octets: Uint8Array, flux: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([octets as BlobPart]).stream().pipeThrough(flux)).arrayBuffer());
}

export function garderPourClasse(elements: Element[], classe: string): Element[] {
  const eleves = new Set(elements.filter((e) => e.k.startsWith("e:") && !e.x && (e.v as { level?: string } | null)?.level === classe).map((e) => e.k.slice(2)));
  return elements.filter((e) => {
    if (e.x) return false;
    const [type, a = "", ...suite] = e.k.split(":"), b = suite.join(":");
    if (type === "e") return eleves.has(e.k.slice(2));
    if (type === "n") return eleves.has(a);
    if (type === "i") return true; // nom, logo et réglages de l'école ; les signatures ont leur propre clé
    if (type === "s") return a === "enseignant" && b === classe;
    if (!["l", "o", "m", "c"].includes(type)) return false;
    if (COMMUNES.has(a)) return true;
    if (type !== "m") return false;
    if (a === "teacherNames" || a === "teacherPhones") return b === classe;
    if (a === "exceptionAdmissions") return eleves.has(b);
    if (a === "epsGroups" || a === "epsGrandesClasses") return b.endsWith("|" + classe); // « année|classe »
    return false;
  });
}

// contenu : état « ecole » tel que le logiciel l'a déposé (JSON gzip en base64). Rend null si la classe n'y a aucun élève.
export async function etatDeClasse(contenu: string, classe: string): Promise<{ contenu: string; tailleBrute: number; eleves: number } | null> {
  let octets: Uint8Array = Buffer.from(contenu, "base64");
  if (octets[0] === 0x1f && octets[1] === 0x8b) octets = await passer(octets, new DecompressionStream("gzip"));
  if (octets.length > ETAT_BRUT_MAX) return null;
  const etat = JSON.parse(new TextDecoder().decode(octets)) as Etat;
  if (etat.format !== "gspp-etat" || !Array.isArray(etat.elements)) return null;
  const elements = garderPourClasse(etat.elements.filter((e) => e && typeof e.k === "string"), classe);
  const eleves = elements.filter((e) => e.k.startsWith("e:")).length;
  if (!eleves) return null;
  const texte = JSON.stringify({ ...etat, perimetre: "classe:" + classe, eleves, elements });
  const gz = await passer(new TextEncoder().encode(texte), new CompressionStream("gzip"));
  return { contenu: Buffer.from(gz).toString("base64"), tailleBrute: texte.length, eleves };
}
