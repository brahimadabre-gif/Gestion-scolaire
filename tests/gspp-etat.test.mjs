// Tests de la route /api/gspp/etat (logique src/lib/gspp-etat.ts) avec une base en mémoire,
// et bout à bout avec le vrai moteur du logiciel (gspp-sync-etat.js) : gzip + morceaux.
// Lancement : node tests/gspp-etat.test.mjs [chemin du moteur gspp-sync-etat.js]
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import zlib from "node:zlib";

const dossier = mkdtempSync(join(tmpdir(), "gspp-etat-"));
const sortie = join(dossier, "gspp-etat.mjs");
await build({ entryPoints: ["src/lib/gspp-etat.ts"], bundle: true, platform: "node", format: "esm", outfile: sortie, logLevel: "error" });
const L = await import(pathToFileURL(sortie).href);
rmSync(dossier, { recursive: true, force: true });

let count = 0;
async function test(nom, fn) {
  try { await fn(); count++; } catch (e) { console.error("ÉCHEC : " + nom); throw e; }
}

// ===== Base en mémoire, mêmes règles que les tables Neon =====
function base() {
  const morceaux = [], tetes = new Map(), journal = [];
  const cleT = (e, p) => e + "|" + p;
  const premier = (e, g) => morceaux.filter(m => m.ecoleId === e && m.groupe === g).sort((a, b) => a.partie - b.partie)[0];
  const infos = m => m && ({ perimetre: m.perimetre, total: m.total, tailleBrute: m.tailleBrute, eleves: m.eleves, classes: m.classes, versionLogiciel: m.versionLogiciel, auteur: m.auteur, createdAt: m.createdAt, revision: m.revision, deAppareilId: m.deAppareilId });
  const d = {
    morceaux, tetes, traces: journal, horloge: () => new Date(),
    async tete(e, p) { const t = tetes.get(cleT(e, p)); return t ? { ...t } : null; },
    async avancerTete(e, p, depuis, n) {
      const t = tetes.get(cleT(e, p));
      if (depuis === 0) { if (t) return false; tetes.set(cleT(e, p), { ...n }); return true; }
      if (!t || t.revision !== depuis) return false;
      tetes.set(cleT(e, p), { ...n }); return true;
    },
    async infosGroupe(e, g) { return infos(premier(e, g)) || null; },
    async morceauxRecus(e, g) { return morceaux.filter(m => m.ecoleId === e && m.groupe === g).length; },
    async ecrireMorceau(m) {
      const i = morceaux.findIndex(x => x.ecoleId === m.ecoleId && x.groupe === m.groupe && x.partie === m.partie);
      const ligne = { ...m, revision: 0, taille: m.contenu.length, createdAt: d.horloge() };
      if (i >= 0) morceaux[i] = ligne; else morceaux.push(ligne);
    },
    async lireMorceau(e, g, p) { const m = morceaux.find(x => x.ecoleId === e && x.groupe === g && x.partie === p); return m ? m.contenu : null; },
    async groupeDeRevision(e, p, r) { const m = morceaux.find(x => x.ecoleId === e && x.perimetre === p && x.revision === r); return m ? m.groupe : null; },
    async marquerRevision(e, g, r) { morceaux.forEach(m => { if (m.ecoleId === e && m.groupe === g) m.revision = r; }); },
    async supprimerGroupe(e, g) { for (let i = morceaux.length - 1; i >= 0; i--) if (morceaux[i].ecoleId === e && morceaux[i].groupe === g && morceaux[i].revision === 0) morceaux.splice(i, 1); },
    async purgerIncomplets(e, avant) { for (let i = morceaux.length - 1; i >= 0; i--) if (morceaux[i].ecoleId === e && morceaux[i].revision === 0 && morceaux[i].createdAt < avant) morceaux.splice(i, 1); },
    async purgerRevisions(e, p, j) { for (let i = morceaux.length - 1; i >= 0; i--) { const m = morceaux[i]; if (m.ecoleId === e && m.perimetre === p && m.revision > 0 && j.includes(m.revision)) morceaux.splice(i, 1); } },
    async historique(e, p) { return morceaux.filter(m => m.ecoleId === e && m.partie === 0 && m.revision > 0 && (!p || m.perimetre === p)).map(infos); },
    async journal(x) { journal.push({ ...x, createdAt: d.horloge() }); },
    async compterJournal(a, act, depuis) { return journal.filter(j => j.appareilId === a && j.action === act && j.createdAt >= depuis).length; },
    async purgerJournal(e, avant) { for (let i = journal.length - 1; i >= 0; i--) if (journal[i].ecoleId === e && journal[i].createdAt < avant) journal.splice(i, 1); },
  };
  return d;
}
const directeur = { id: "c_dir", ecoleId: "E1", role: "directeur", assignedClass: null, username: "dir" };
const admin = { id: "c_adm", ecoleId: "E1", role: "primaryAdmin", assignedClass: null, username: "adm" };
const ensCM1 = { id: "c_ens", ecoleId: "E1", role: "enseignant", assignedClass: " CM1 ", username: "ens" };
const sansClasse = { id: "c_ens2", ecoleId: "E1", role: "enseignant", assignedClass: "", username: "ens2" };
const autreEcole = { id: "c_x", ecoleId: "E2", role: "directeur", assignedClass: null, username: "x" };
const infos = { tailleBrute: 100, eleves: 2, classes: 1, versionLogiciel: "2.3.45" };
const appel = (d, moi, app, corps) => L.traiterEtat(d, moi, app, L.corpsEtatSchema.parse(corps), d.horloge());
const dep = (d, moi, app, groupe, depuis, partie = 0, total = 1, contenu = "QUJD") =>
  appel(d, moi, app, { action: "deposer", groupe, partie, total, depuisRevision: depuis, contenu, infos });

await test("périmètre déduit du compte, jamais de l'appareil", () => {
  assert.equal(L.perimetreDe(directeur), "ecole"); assert.equal(L.perimetreDe(admin), "ecole");
  assert.equal(L.perimetreDe(ensCM1), "classe:CM1"); assert.equal(L.perimetreDe(sansClasse), null);
  assert.equal(L.perimetreDe({ ...directeur, role: "developer" }), null);
  // Le corps ne peut pas imposer un périmètre ni une école.
  const c = L.corpsEtatSchema.parse({ action: "lire", perimetre: "ecole", ecoleId: "E2" });
  assert.deepEqual(c, { action: "lire" });
});

await test("lire : vide, puis révision 1, puis « à jour »", async () => {
  const d = base();
  assert.deepEqual((await appel(d, directeur, "A1", { action: "lire" })).donnees, { perimetre: "ecole", ecole: "E1", revision: 0, vide: true });
  const r = await dep(d, directeur, "A1", "groupe0001", 0);
  assert.equal(r.donnees.revision, 1); assert.equal(r.donnees.complete, true);
  const l = (await appel(d, admin, "A2", { action: "lire" })).donnees;
  assert.equal(l.revision, 1); assert.equal(l.aJour, false); assert.equal(l.eleves, 2); assert.equal(l.auteur, "dir"); assert.equal(l.versionLogiciel, "2.3.45");
  assert.equal((await appel(d, admin, "A2", { action: "lire", connue: 1 })).donnees.aJour, true);
});

await test("dépôt en plusieurs morceaux, téléchargement morceau par morceau", async () => {
  const d = base();
  assert.equal((await dep(d, directeur, "A1", "groupe0002", 0, 0, 3, "AAAA")).donnees.complete, false);
  assert.equal((await dep(d, directeur, "A1", "groupe0002", 0, 2, 3, "CCCC")).donnees.recus, 2);
  assert.equal((await appel(d, directeur, "A1", { action: "lire" })).donnees.revision, 0, "incomplet : pas de révision");
  const fin = await dep(d, directeur, "A1", "groupe0002", 0, 1, 3, "BBBB");
  assert.equal(fin.donnees.revision, 1);
  const parts = [];
  for (let p = 0; p < 3; p++) parts.push((await appel(d, admin, "A2", { action: "morceau", revision: 1, partie: p })).donnees.contenu);
  assert.deepEqual(parts, ["AAAA", "BBBB", "CCCC"]);
});

await test("dépôt parti d'une révision dépassée : refusé (rafraîchir), rien n'est écrasé", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0003", 0);                       // révision 1
  await dep(d, directeur, "TEL", "groupe0004", 1, 0, 1, "VEVM");          // révision 2
  const r = await dep(d, directeur, "PC", "groupe0005", 1, 0, 1, "UEND"); // le PC croit être à 1
  assert.equal(r.ok, false); assert.equal(r.statut, 409); assert.equal(r.extra.rafraichir, true); assert.equal(r.extra.revision, 2);
  assert.equal((await appel(d, directeur, "PC", { action: "morceau", revision: 2, partie: 0 })).donnees.contenu, "VEVM");
  assert.ok(!d.morceaux.some(m => m.groupe === "groupe0005"), "envoi refusé effacé");
});

await test("deux dépôts simultanés depuis la même révision : un seul gagne", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0006", 0);
  // Les deux commencent (morceau 0 sur 2) depuis la révision 1…
  await dep(d, directeur, "PC", "groupe0007", 1, 0, 2, "UEMx");
  await dep(d, directeur, "TEL", "groupe0008", 1, 0, 2, "VEVM");
  // …et terminent en même temps.
  const [a, b] = await Promise.all([dep(d, directeur, "PC", "groupe0007", 1, 1, 2, "UEMy"), dep(d, directeur, "TEL", "groupe0008", 1, 1, 2, "VEVN")]);
  assert.equal([a, b].filter(x => x.ok).length, 1);
  assert.equal([a, b].filter(x => !x.ok && x.extra && x.extra.rafraichir).length, 1);
  assert.equal((await appel(d, directeur, "PC", { action: "lire" })).donnees.revision, 2);
});

await test("morceau renvoyé après coupure d'un dépôt accepté : même réponse, rien de réécrit", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0009", 0);
  const r = await dep(d, directeur, "PC", "groupe0009", 0);
  assert.equal(r.ok, true); assert.equal(r.donnees.revision, 1); assert.equal(r.donnees.dejaRecu, true);
  assert.equal((await appel(d, directeur, "PC", { action: "lire" })).donnees.revision, 1);
});

await test("groupe d'un autre appareil ou d'un autre périmètre : refusé", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0010", 0, 0, 2);
  const r = await dep(d, directeur, "TEL", "groupe0010", 0, 1, 2);
  assert.equal(r.statut, 409); assert.match(r.message, /Groupe déjà utilisé/);
});

await test("enseignant : seulement sa classe ; ne voit pas l'état de la direction", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0011", 0, 0, 1, "RElS");
  const l = (await appel(d, ensCM1, "E", { action: "lire" })).donnees;
  assert.deepEqual(l, { perimetre: "classe:CM1", ecole: "E1", revision: 0, vide: true });
  assert.equal((await appel(d, ensCM1, "E", { action: "morceau", revision: 1, partie: 0 })).statut, 404);
  await dep(d, ensCM1, "E", "groupe0012", 0, 0, 1, "RU5T");
  assert.equal((await appel(d, ensCM1, "E2", { action: "morceau", revision: 1, partie: 0 })).donnees.contenu, "RU5T");
  assert.equal((await appel(d, directeur, "PC", { action: "morceau", revision: 1, partie: 0 })).donnees.contenu, "RElS", "la direction garde son état");
  const h = (await appel(d, ensCM1, "E", { action: "historique" })).donnees.revisions;
  assert.deepEqual(h.map(x => x.perimetre), ["classe:CM1"]);
  const hd = (await appel(d, directeur, "PC", { action: "historique" })).donnees.revisions;
  assert.equal(hd.length, 2, "la direction voit tous les périmètres de son école");
  assert.equal((await appel(d, sansClasse, "E3", { action: "lire" })).statut, 403);
});

await test("autre école : jamais visible", async () => {
  const d = base();
  await dep(d, directeur, "PC", "groupe0013", 0);
  assert.equal((await appel(d, autreEcole, "X", { action: "lire" })).donnees.vide, true);
  assert.equal((await appel(d, autreEcole, "X", { action: "morceau", revision: 1, partie: 0 })).statut, 404);
  assert.deepEqual((await appel(d, autreEcole, "X", { action: "historique" })).donnees.revisions, []);
});

await test("10 révisions gardées, les plus anciennes effacées ; version ancienne relisible", async () => {
  const d = base();
  for (let i = 0; i < 13; i++) await dep(d, directeur, "PC", "groupe" + String(100 + i).padStart(4, "0"), i, 0, 1, "UjE" + String.fromCharCode(65 + i));
  const h = (await appel(d, directeur, "PC", { action: "historique" })).donnees.revisions;
  assert.deepEqual(h.map(x => x.revision), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
  assert.equal((await appel(d, directeur, "PC", { action: "morceau", revision: 4, partie: 0 })).donnees.contenu, "UjED");
  assert.equal((await appel(d, directeur, "PC", { action: "morceau", revision: 3, partie: 0 })).statut, 404);
});

await test("synchronisation automatique : dernière version de chaque jour gardée 14 jours", async () => {
  const d = base(), fin = Date.UTC(2026, 11, 23, 18);
  let rev = 0;
  for (let j = 20; j >= 0; j--) for (let k = 0; k < 12; k++) {
    d.horloge = () => new Date(fin - j * 86400e3 - (11 - k) * 600e3);
    assert.ok((await dep(d, directeur, "PC", "jour" + String(rev).padStart(6, "0"), rev)).ok); rev++;
  }
  const h = (await appel(d, directeur, "PC", { action: "historique" })).donnees.revisions.map(x => x.revision);
  assert.deepEqual(h.slice(0, 10), Array.from({ length: 10 }, (_, i) => rev - i));
  assert.deepEqual(h.slice(10), Array.from({ length: 14 }, (_, i) => rev - 12 * (i + 1)));
});

await test("contrôles : base64, taille, morceaux, fréquence, envoi abandonné", async () => {
  const d = base();
  assert.equal((await dep(d, directeur, "PC", "groupe0020", 0, 0, 1, "pas du base64!")).statut, 400);
  assert.throws(() => L.corpsEtatSchema.parse({ action: "deposer", groupe: "court", partie: 0, total: 1, depuisRevision: 0, contenu: "QUJD", infos }));
  assert.throws(() => L.corpsEtatSchema.parse({ action: "deposer", groupe: "groupe0021", partie: 0, total: 31, depuisRevision: 0, contenu: "QUJD", infos }));
  assert.throws(() => L.corpsEtatSchema.parse({ action: "deposer", groupe: "groupe0021", partie: 0, total: 1, depuisRevision: 0, contenu: "A".repeat(3_000_001), infos }));
  // Envoi abandonné depuis plus d'une heure : retiré au dépôt suivant.
  const vieux = Date.now() - 2 * 3600e3;
  d.horloge = () => new Date(vieux);
  await dep(d, directeur, "PC", "groupe0022", 0, 0, 2);
  d.horloge = () => new Date();
  await dep(d, directeur, "PC", "groupe0023", 0);
  assert.ok(!d.morceaux.some(m => m.groupe === "groupe0022"));
  // Fréquence : 60 dépôts par heure et par appareil.
  for (let i = 0; i < 59; i++) await dep(d, directeur, "PC", "groupe" + String(200 + i).padStart(4, "0"), i + 1);
  const r = await dep(d, directeur, "PC", "groupe0300", 60);
  assert.equal(r.statut, 429);
  assert.equal((await dep(d, directeur, "TEL", "groupe0301", 60)).ok, true, "un autre appareil n'est pas bloqué");
});

// ===== Bout à bout avec le vrai moteur du logiciel =====
const moteur = process.argv[2] || "C:/Users/brahi/Desktop/VIDEO/Nouveau dossier/tt/GSPP_source_v2.3.33_verrouillage/dist/sync/gspp-sync-etat.js";
await import(pathToFileURL(moteur).href);
const S = globalThis.GSPP_SYNC_ETAT;
let n = 0;
const nouveauGroupe = () => "grp_" + (++n).toString().padStart(8, "0");
async function synchroniser(d, compte, app, a, choix, taille = 3000) {
  for (let essai = 0; essai < 3; essai++) {
    const m = S.registre(a.data);
    const l = (await appel(d, compte, app, { action: "lire", connue: m.revision })).donnees;
    a.perimetre = l.perimetre;
    if (!l.aJour && l.revision > m.revision) {
      let b64 = "";
      for (let p = 0; p < l.total; p++) b64 += (await appel(d, compte, app, { action: "morceau", revision: l.revision, partie: p })).donnees.contenu;
      const etat = JSON.parse(zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8"));
      S.appliquer(a.data, a.extras, S.analyser(a.data, a.extras, etat, { perimetre: l.perimetre }), choix);
      S.noterRevision(a.data, l.revision);
    }
    if (!S.aDeposer(a.data, a.extras, { perimetre: a.perimetre }) && l.revision > 0) return;
    const etat = S.construireEtat(a.data, a.extras, { perimetre: a.perimetre, auteur: app });
    const b64 = zlib.gzipSync(JSON.stringify(etat)).toString("base64");
    const parts = []; for (let i = 0; i < b64.length; i += taille) parts.push(b64.slice(i, i + taille));
    const groupe = nouveauGroupe(); let r;
    for (let p = 0; p < parts.length; p++) {
      r = await L.traiterEtat(d, compte, app, L.corpsEtatSchema.parse({ action: "deposer", groupe, partie: p, total: parts.length, depuisRevision: S.registre(a.data).revision, contenu: parts[p], infos }));
      if (!r.ok) break;
    }
    if (r.ok) { S.marquerDepose(a.data, etat, r.donnees.revision); return; }
    assert.equal(r.extra.rafraichir, true);
  }
  throw new Error("3 refus");
}

await test("bout à bout : Windows → serveur → Android → serveur → Windows (morceaux gzip)", async () => {
  const d = base();
  const eleves = []; const notes = {};
  for (let i = 0; i < 130; i++) { eleves.push({ id: "e" + i, lastName: "NOM" + i, firstName: "Awa", level: "CM" + (1 + (i % 2)) }); notes["e" + i] = { s1: { c1: i % 20 } }; }
  const pc = { data: { schoolInfo: { name: "EPP Fictive", docLogo: "data:image/png;base64,TE9HTw==" }, students: eleves, grades: notes, subjects: [{ id: "s1", name: "Maths" }], levels: ["CM1", "CM2"] }, extras: { signatures: { directeur: "data:sig" }, caisse: { operations: { o1: { id: "o1", montant: 500 } } } } };
  await synchroniser(d, directeur, "PC", pc);
  assert.ok(d.morceaux.filter(m => m.revision === 1).length > 1, "envoyé en plusieurs morceaux");
  const tel = { data: { schoolInfo: {}, students: [], grades: {} }, extras: {} };
  await synchroniser(d, admin, "TEL", tel, { tout: "enLigne" });
  assert.equal(tel.data.students.length, 130); assert.equal(tel.extras.signatures.directeur, "data:sig"); assert.equal(tel.extras.caisse.operations.o1.montant, 500);
  tel.data.grades.e5.s1.c1 = 19; pc.data.grades.e6.s1.c1 = 18;
  await synchroniser(d, admin, "TEL", tel);
  await synchroniser(d, directeur, "PC", pc);           // refusé une fois ? non : relit d'abord, fusionne, dépose
  await synchroniser(d, admin, "TEL", tel);
  for (const a of [pc, tel]) { assert.equal(a.data.grades.e5.s1.c1, 19); assert.equal(a.data.grades.e6.s1.c1, 18); }
  // Enseignant de CM1 : ses deux appareils.
  const ens1 = { data: JSON.parse(JSON.stringify(pc.data)), extras: {} };
  await synchroniser(d, ensCM1, "ENS1", ens1);
  const ens2 = { data: { students: [], grades: {} }, extras: {} };
  await synchroniser(d, ensCM1, "ENS2", ens2, { tout: "enLigne" });
  assert.equal(ens2.data.students.length, 65); assert.ok(ens2.data.students.every(e => e.level === "CM1"));
  assert.equal(ens2.extras.caisse, undefined);
});

await test("bout à bout : dépôt concurrent → rafraîchir → fusion sans perte", async () => {
  const d = base();
  const mk = () => ({ data: { schoolInfo: { name: "EPP" }, students: [{ id: "a", lastName: "A", level: "CM1" }, { id: "b", lastName: "B", level: "CM1" }], grades: { a: { s: { c: 1 } }, b: { s: { c: 1 } } } }, extras: {} });
  const pc = mk(); await synchroniser(d, directeur, "PC", pc);
  const tel = { data: { students: [], grades: {} }, extras: {} }; await synchroniser(d, directeur, "TEL", tel, { tout: "enLigne" });
  pc.data.grades.a.s.c = 7; tel.data.grades.b.s.c = 9;
  await synchroniser(d, directeur, "TEL", tel);
  // Le PC dépose depuis la révision 2 alors que l'état en ligne est à 3 : la 1re tentative est refusée sans rien perdre.
  const avant = d.traces.filter(j => j.resultat === "rafraichir").length;
  const m = S.registre(pc.data); const vraie = m.revision;
  const etat = S.construireEtat(pc.data, pc.extras, { perimetre: "ecole" });
  const r = await L.traiterEtat(d, directeur, "PC", L.corpsEtatSchema.parse({ action: "deposer", groupe: nouveauGroupe(), partie: 0, total: 1, depuisRevision: vraie, contenu: zlib.gzipSync(JSON.stringify(etat)).toString("base64"), infos }));
  assert.equal(r.statut, 409); assert.equal(d.traces.filter(j => j.resultat === "rafraichir").length, avant + 1);
  await synchroniser(d, directeur, "PC", pc);
  await synchroniser(d, directeur, "TEL", tel);
  for (const a of [pc, tel]) { assert.equal(a.data.grades.a.s.c, 7); assert.equal(a.data.grades.b.s.c, 9); }
});

await test("enseignant, appareil vide : sa classe est tirée de l'état de la direction, et rien d'autre", async () => {
  const d = base();
  const eleves = [], notes = {};
  for (let i = 0; i < 40; i++) { eleves.push({ id: "e" + i, lastName: "NOM" + i, firstName: "Awa", level: i % 2 ? "CM1" : "CM2" }); notes["e" + i] = { s1: { c1: i % 20 } }; }
  const pc = { data: { schoolInfo: { name: "EPP Fictive" }, students: eleves, grades: notes, subjects: [{ id: "s1", name: "Maths" }], levels: ["CM1", "CM2"],
    teacherNames: { CM1: "YAO", CM2: "KONE" }, teacherPhones: { CM1: "01", CM2: "SECRET-TEL" }, teacherDossiers: { CM2: { note: "SECRET-DOSSIER" } }, teacherDirectory: [{ id: "t1", name: "SECRET-ANNUAIRE" }],
    formerStudents: [{ id: "f1", lastName: "SECRET-ANCIEN" }], exceptionAdmissions: { e1: true, e2: true }, epsGroups: { "2026-2027|CM1": { studentIds: ["e1"] }, "2026-2027|CM2": { studentIds: ["SECRET-EPS"] } } },
    extras: { signatures: { directeur: "SECRET-SIGNATURE", enseignants: { CM1: "sig-cm1", CM2: "SECRET-SIG-CM2" } }, caisse: { operations: { o1: { id: "o1", libelle: "SECRET-CAISSE" } } }, renforcement: { cours: { r1: { id: "r1", nom: "SECRET-COURS" } } }, archives: { z1: { id: "z1", nom: "SECRET-ARCHIVE" } } } };
  await synchroniser(d, directeur, "PC", pc, undefined, 400);
  // Appareil non vide (ou logiciel plus ancien) : rien n'est préparé.
  assert.equal((await appel(d, ensCM1, "E", { action: "lire", connue: 0 })).donnees.vide, true);
  assert.equal((await appel(d, ensCM1, "E", { action: "lire", connue: 0, vierge: false })).donnees.vide, true);
  // Deux appareils neufs en même temps : une seule version, la même pour les deux.
  const [l, l2] = (await Promise.all(["E", "E2"].map(a => appel(d, ensCM1, a, { action: "lire", connue: 0, vierge: true })))).map(r => r.donnees);
  assert.equal(l.revision, 1); assert.equal(l2.revision, 1); assert.equal(l.eleves, 20); assert.equal(l.perimetre, "classe:CM1");
  assert.equal(new Set(d.morceaux.filter(m => m.perimetre === "classe:CM1").map(m => m.groupe)).size, 1);
  let b64 = ""; for (let p = 0; p < l.total; p++) b64 += (await appel(d, ensCM1, "E", { action: "morceau", revision: 1, partie: p })).donnees.contenu;
  const texte = zlib.gunzipSync(Buffer.from(b64, "base64")).toString("utf8");
  assert.ok(!texte.includes("SECRET"), "aucune donnée réservée à la direction ou aux collègues");
  const tel = { data: { students: [], grades: {} }, extras: {} };
  S.appliquer(tel.data, tel.extras, S.analyser(tel.data, tel.extras, JSON.parse(texte), { perimetre: l.perimetre, ecole: "" }), { tout: "enLigne" }); S.noterRevision(tel.data, 1);
  assert.deepEqual(tel.data.students, eleves.filter(e => e.level === "CM1"));
  assert.deepEqual(tel.data.grades, Object.fromEntries(eleves.filter(e => e.level === "CM1").map(e => [e.id, notes[e.id]])));
  assert.deepEqual(tel.data.exceptionAdmissions, { e1: true }); assert.deepEqual(tel.data.teacherNames, { CM1: "YAO" });
  assert.equal(tel.extras.signatures.enseignants.CM1, "sig-cm1"); assert.equal(tel.extras.signatures.directeur, undefined);
  assert.equal(S.aDeposer(tel.data, tel.extras, { perimetre: "classe:CM1" }), 0, "rien à renvoyer après la réception");
  // La classe de l'enseignant n'est plus jamais remplacée par celle de la direction.
  tel.data.grades.e1.s1.c1 = 17; await synchroniser(d, ensCM1, "E", tel);
  pc.data.grades.e1.s1.c1 = 3; await synchroniser(d, directeur, "PC", pc);
  assert.equal((await appel(d, ensCM1, "E3", { action: "lire", connue: 0, vierge: true })).donnees.revision, 2);
});

await test("enseignant, appareil vide : autre école, classe sans élève, état illisible → « rien en ligne »", async () => {
  const d = base();
  assert.equal((await appel(d, ensCM1, "E", { action: "lire", vierge: true })).donnees.vide, true, "aucun état de direction");
  await dep(d, directeur, "PC", "groupe0400", 0, 0, 1, "RElS");
  const erreur = console.error; console.error = () => {};
  assert.equal((await appel(d, ensCM1, "E", { action: "lire", vierge: true })).donnees.vide, true, "illisible : pas d'erreur");
  console.error = erreur;
  assert.equal((await appel(d, { ...ensCM1, ecoleId: "E2" }, "E", { action: "lire", vierge: true })).donnees.vide, true);
  await synchroniser(d, directeur, "PC2", { data: { students: [], grades: {} }, extras: {} }).catch(() => {});
  assert.ok(!d.morceaux.some(m => m.perimetre.startsWith("classe:")));
});

console.log(count + " tests réussis (route état de l'école)");
