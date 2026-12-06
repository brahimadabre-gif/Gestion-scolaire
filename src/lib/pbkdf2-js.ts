// PBKDF2-HMAC-SHA256 (sortie de 32 octets) écrit en JavaScript pur.
// Pourquoi : sur Cloudflare Workers, le calcul natif (node:crypto / WebCrypto) refuse plus de
// 100 000 tours, alors que le logiciel GSPP utilise 210 000 tours. Les états intérieur et
// extérieur du HMAC sont calculés une fois, puis chaque tour ne coûte que 2 compressions SHA-256.
const K = new Int32Array([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const IV: number[] = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const W = new Int32Array(64);

// Compresse le bloc W[0..15] à partir de l'état st (8 mots), résultat dans out.
function compresser(st: ArrayLike<number>, out: Int32Array) {
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15], y = W[i - 2];
    W[i] = (W[i - 16] + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + W[i - 7]
      + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
  }
  let a = st[0], b = st[1], c = st[2], d = st[3], e = st[4], f = st[5], g = st[6], h = st[7];
  for (let i = 0; i < 64; i++) {
    const t1 = (h + (((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7)))
      + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
    const t2 = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10)))
      + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
  }
  out[0] = (st[0] + a) | 0; out[1] = (st[1] + b) | 0; out[2] = (st[2] + c) | 0; out[3] = (st[3] + d) | 0;
  out[4] = (st[4] + e) | 0; out[5] = (st[5] + f) | 0; out[6] = (st[6] + g) | 0; out[7] = (st[7] + h) | 0;
}

// SHA-256 complet d'un message court ou long (sert pour la clé longue et le premier tour).
function sha256Etat(debut: ArrayLike<number>, octets: Uint8Array, dejaLus: number): Int32Array {
  const st = Int32Array.from(debut as ArrayLike<number>);
  const total = dejaLus + octets.length;
  const reste = (octets.length + 9 + 63) & ~63;
  const buf = new Uint8Array(reste);
  buf.set(octets); buf[octets.length] = 0x80;
  const bits = total * 8;
  buf[reste - 4] = (bits >>> 24) & 255; buf[reste - 3] = (bits >>> 16) & 255; buf[reste - 2] = (bits >>> 8) & 255; buf[reste - 1] = bits & 255;
  buf[reste - 5] = Math.floor(bits / 2 ** 32) & 255;
  for (let o = 0; o < reste; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = (buf[o + 4 * i] << 24) | (buf[o + 4 * i + 1] << 16) | (buf[o + 4 * i + 2] << 8) | buf[o + 4 * i + 3];
    compresser(st, st);
  }
  return st;
}
function motsVersOctets(m: ArrayLike<number>): Uint8Array {
  const r = new Uint8Array(m.length * 4);
  for (let i = 0; i < m.length; i++) { r[4 * i] = m[i] >>> 24; r[4 * i + 1] = (m[i] >>> 16) & 255; r[4 * i + 2] = (m[i] >>> 8) & 255; r[4 * i + 3] = m[i] & 255; }
  return r;
}

export function pbkdf2Sha256Js(motDePasse: string, sel: Uint8Array, iterations: number): Uint8Array {
  let cle: Uint8Array = new TextEncoder().encode(motDePasse);
  if (cle.length > 64) cle = motsVersOctets(sha256Etat(IV, cle, 0));
  const ipad = new Uint8Array(64).fill(0x36), opad = new Uint8Array(64).fill(0x5c);
  for (let i = 0; i < cle.length; i++) { ipad[i] ^= cle[i]; opad[i] ^= cle[i]; }
  const etatI = new Int32Array(8), etatO = new Int32Array(8);
  for (let i = 0; i < 16; i++) W[i] = (ipad[4 * i] << 24) | (ipad[4 * i + 1] << 16) | (ipad[4 * i + 2] << 8) | ipad[4 * i + 3];
  compresser(IV, etatI);
  for (let i = 0; i < 16; i++) W[i] = (opad[4 * i] << 24) | (opad[4 * i + 1] << 16) | (opad[4 * i + 2] << 8) | opad[4 * i + 3];
  compresser(IV, etatO);

  // U1 = HMAC(P, sel || 00000001)
  const s = new Uint8Array(sel.length + 4); s.set(sel); s[sel.length + 3] = 1;
  const inner = sha256Etat(etatI, s, 64);
  const u = sha256Etat(etatO, motsVersOctets(inner), 64);
  const t = Int32Array.from(u);
  const tmp = new Int32Array(8);
  // Tours suivants : message de 32 octets → un seul bloc rembourré (longueur 96 octets = 768 bits).
  for (let n = 1; n < iterations; n++) {
    for (let i = 0; i < 8; i++) W[i] = u[i];
    W[8] = 0x80000000; W[9] = 0; W[10] = 0; W[11] = 0; W[12] = 0; W[13] = 0; W[14] = 0; W[15] = 768;
    compresser(etatI, tmp);
    for (let i = 0; i < 8; i++) W[i] = tmp[i];
    W[8] = 0x80000000; W[9] = 0; W[10] = 0; W[11] = 0; W[12] = 0; W[13] = 0; W[14] = 0; W[15] = 768;
    compresser(etatO, u);
    for (let i = 0; i < 8; i++) t[i] ^= u[i];
  }
  return motsVersOctets(t);
}
