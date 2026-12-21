// Crée la paire de clés des comptes développeur temporaires (à lancer UNE fois, par vous).
//  - la clé PRIVÉE part directement dans le secret Cloudflare GSPP_DEV_CLE_PRIVEE (jamais affichée ni écrite sur le disque) ;
//  - la clé PUBLIQUE est écrite dans cle-publique-dev.json (pas secrète) : elle sera mise dans les logiciels.
// Utilisation (dans le dossier du site) :  node scripts/generer-cle-dev.mjs
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const priv = JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey));
const pub = await crypto.subtle.exportKey("jwk", publicKey);
const p = spawn("npx", ["wrangler", "secret", "put", "GSPP_DEV_CLE_PRIVEE"], { stdio: ["pipe", "inherit", "inherit"], shell: true });
p.stdin.write(priv); p.stdin.end();
p.on("exit", (code) => {
  if (code !== 0) { console.error("\nÉchec de l'envoi du secret (code " + code + "). Rien n'a été écrit."); process.exit(code || 1); }
  writeFileSync("cle-publique-dev.json", JSON.stringify({ kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, null, 2));
  console.log("\n✅ Secret GSPP_DEV_CLE_PRIVEE envoyé à Cloudflare. Clé publique écrite dans cle-publique-dev.json.");
});
