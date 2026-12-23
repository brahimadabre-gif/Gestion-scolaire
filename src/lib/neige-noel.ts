// ── Neige de Noël (maquette A « Neige vivante ») ─────────────
// Flocons dessinés sur un canevas posé au-dessus de la page, sans jamais gêner les
// clics. La neige s'écarte de la souris, se dépose sur les boutons et les cartes, et
// se balaie en passant dessus. Chargé seulement pendant la période (voir noel-periode.ts).

type Genre = "rond" | "cristal" | "etoile";
type Flocon = { x: number; y: number; r: number; vy: number; ph: number; rot: number; vr: number; vx: number; py: number; genre: Genre; libre: boolean };
type Sol = { h: Float32Array; but: Float32Array; rayon: number };

const PAS = 5; // largeur d'une colonne de neige déposée, en pixels
const CIBLES = 'header .rounded-full, main a, main button, main [class*="rounded-2xl"], main [class*="rounded-3xl"], .bouton-wa, .fixed[role=region]';
const hasard = (a: number, b: number) => a + Math.random() * (b - a);

/** Lance la neige sur ce canevas et renvoie la fonction qui l'arrête. */
export function lancerNeige(toile: HTMLCanvasElement): () => void {
  const contexte = toile.getContext("2d");
  if (!contexte) return () => {};
  const ctx = contexte;
  const petit = () => innerWidth < 640;
  const nuit = () => document.documentElement.classList.contains("dark");
  const souris = { x: -999, y: -999, vx: 0, vy: 0 };
  const sols = new Map<Element, Sol>();
  const images = new Map<string, HTMLCanvasElement>();
  let flocons: Flocon[] = [];
  let echelle = 1, dernier = 0, image = 0;

  // Flocons bleutés sur la page claire (blanc sur blanc ne se verrait pas), blancs en thème sombre
  function dessin(genre: Genre, sombre: boolean) {
    const cle = genre + sombre;
    const deja = images.get(cle);
    if (deja) return deja;
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d")!;
    x.translate(32, 32);
    if (genre === "rond") {
      const g = x.createRadialGradient(-6, -7, 2, 0, 0, 26);
      g.addColorStop(0, "#fff");
      if (sombre) { g.addColorStop(0.55, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); }
      else { g.addColorStop(0.5, "#dcecfb"); g.addColorStop(0.85, "rgba(126,177,226,.85)"); g.addColorStop(1, "rgba(126,177,226,0)"); }
      x.fillStyle = g;
      x.beginPath(); x.arc(0, 0, 27, 0, 7); x.fill();
    } else {
      x.strokeStyle = sombre ? "#fff" : "#5f9fd8";
      x.lineWidth = 3.4;
      x.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        x.save(); x.rotate((i * Math.PI) / 3); x.beginPath();
        x.moveTo(0, 0); x.lineTo(0, -27); x.moveTo(-7, -24); x.lineTo(0, -17); x.lineTo(7, -24);
        if (genre === "etoile") { x.moveTo(-6, -14); x.lineTo(0, -9); x.lineTo(6, -14); }
        x.stroke(); x.restore();
      }
    }
    images.set(cle, c);
    return c;
  }

  function flocon(haut: boolean): Flocon {
    const p = Math.random(), r = p < 0.72 ? hasard(2.4, 5.2) : hasard(6, 11);
    return { x: hasard(-40, innerWidth + 40), y: haut ? hasard(-innerHeight * 0.5, -10) : hasard(-20, innerHeight), r, vy: 0.35 + r * 0.11 + hasard(0, 0.4), ph: hasard(0, 6.3), rot: hasard(0, 6), vr: hasard(-0.015, 0.015), vx: 0, py: 0, genre: p < 0.72 ? "rond" : p < 0.86 ? "cristal" : "etoile", libre: false };
  }

  // Boutons et cartes visibles à l'écran sur lesquels la neige peut se poser
  function chercherSols() {
    const bas = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
    const vus = new Set<Element>();
    for (const e of document.querySelectorAll(CIBLES)) {
      if (vus.size > 16) break;
      const r = e.getBoundingClientRect();
      if (r.width < 92 || r.height < 30 || r.top < 6 || r.top > innerHeight - 8) continue;
      if (!e.closest("header") && !e.matches(".fixed") && r.top < bas + 6) continue;
      const s = getComputedStyle(e);
      if (s.visibility === "hidden" || Number(s.opacity) < 0.3) continue;
      const transparent = s.backgroundColor === "rgba(0, 0, 0, 0)" || s.backgroundColor === "transparent";
      if (transparent && s.backgroundImage === "none" && s.borderTopWidth === "0px") continue;
      if ([...vus].some((v) => v.contains(e) && Math.abs(v.getBoundingClientRect().top - r.top) < 14)) continue;
      vus.add(e);
      const n = Math.ceil(r.width / PAS);
      if (sols.get(e)?.h.length !== n) {
        const k = hasard(0, 9);
        sols.set(e, { h: new Float32Array(n), but: Float32Array.from({ length: n }, (_, i) => 6.5 + 3 * Math.sin(i * 0.21 + k) + 2 * Math.sin(i * 0.57 + k * 2)), rayon: Math.min(r.height / 2, parseFloat(s.borderTopLeftRadius) || 0) });
      }
    }
    for (const e of sols.keys()) if (!vus.has(e)) sols.delete(e);
  }

  function tomber(dt: number) {
    const voulus = petit() ? 74 : 175;
    if (flocons.reduce((n, f) => n + (f.libre ? 0 : 1), 0) < voulus) flocons.push(flocon(true));
    const sombre = nuit();
    ctx.save();
    flocons = flocons.filter((f) => {
      f.ph += 0.018 * dt; f.rot += f.vr * dt;
      const dx = f.x - souris.x, dy = f.y - souris.y, d = Math.hypot(dx, dy);
      if (d < 105 && d > 1) { const k = (1 - d / 105) * 0.9; f.vx += (dx / d) * k * dt; f.py += (dy / d) * k * dt; }
      f.vx *= Math.pow(0.94, dt); f.py *= Math.pow(0.92, dt);
      f.x += (Math.sin(f.ph) * 0.45 + 0.15 * (0.6 + f.r * 0.08) + f.vx) * dt;
      f.y += (f.vy + f.py) * dt;
      if (f.y > innerHeight + 14 || f.x < -70 || f.x > innerWidth + 70) {
        if (f.libre) return false;
        Object.assign(f, flocon(true), { y: -14 });
      }
      ctx.globalAlpha = f.genre === "rond" ? 0.95 : 0.8;
      ctx.setTransform(echelle, 0, 0, echelle, f.x * echelle, f.y * echelle);
      ctx.rotate(f.rot);
      ctx.drawImage(dessin(f.genre, sombre), -f.r, -f.r, f.r * 2, f.r * 2);
      return true;
    });
    ctx.restore();
  }

  function deposer(dt: number) {
    const sombre = nuit();
    for (const [e, s] of sols) {
      const r = e.getBoundingClientRect(), n = s.h.length;
      if (!r.width || r.top > innerHeight || r.bottom < 0) continue;
      const bord = (i: number) => Math.min(i * PAS, r.width - i * PAS);
      // Creux laissé par l'arrondi du bouton : la neige suit la courbe
      const courbe = (i: number) => (s.rayon && bord(i) < s.rayon ? Math.min(14, s.rayon - Math.sqrt(Math.max(0, s.rayon ** 2 - (s.rayon - bord(i)) ** 2))) : 0);
      for (let i = 0; i < n; i++) {
        const b = bord(i) - s.rayon * 0.55, max = b <= 0 ? 0 : s.but[i] * Math.min(1, b / 14);
        s.h[i] += (max - s.h[i]) * 0.0035 * dt;
      }
      for (const f of flocons) {
        if (f.libre || f.py >= 0.3 || f.x <= r.left || f.x >= r.right || f.y <= r.top - 9 || f.y >= r.top + 2) continue;
        const i = Math.floor((f.x - r.left) / PAS);
        for (let k = -3; k <= 3; k++) if (s.h[i + k] > 0) s.h[i + k] = Math.min(13, s.h[i + k] + f.r * 0.1 * (1 - Math.abs(k) / 4));
        f.y = innerHeight + 40;
      }
      // La souris balaie la neige déposée
      if (Math.abs(souris.y - r.top) < 26 && souris.x > r.left - 10 && souris.x < r.right + 10 && Math.hypot(souris.vx, souris.vy) > 0.4) {
        const c = (souris.x - r.left) / PAS;
        for (let i = Math.max(0, Math.floor(c - 6)); i < Math.min(n, c + 6); i++) {
          if (s.h[i] <= 1.5) continue;
          if (Math.random() < 0.5) flocons.push({ ...flocon(false), x: r.left + i * PAS, y: r.top - 6, r: hasard(2, 4.5), genre: "rond", vx: souris.vx * 0.25 + hasard(-1.5, 1.5), py: hasard(-4, -1), libre: true });
          s.h[i] *= 0.15;
        }
      }
      ctx.beginPath();
      ctx.moveTo(r.left, r.top + 1.5 + courbe(0));
      for (let i = 0; i < n; i++) ctx.lineTo(r.left + i * PAS, r.top - s.h[i] + courbe(i));
      for (let i = n - 1; i >= 0; i--) ctx.lineTo(r.left + i * PAS, r.top + courbe(i) + (s.h[i] > 1 ? 2.5 + Math.sin(i * 0.8) * 1.2 : 0));
      ctx.closePath();
      const g = ctx.createLinearGradient(0, r.top - 12, 0, r.top + 4);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, sombre ? "#dbeafe" : "#cfe3f6");
      ctx.fillStyle = g;
      ctx.shadowColor = "rgba(56,110,165,.5)";
      ctx.shadowBlur = 3 * echelle;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function boucle(t: number) {
    image = requestAnimationFrame(boucle);
    const dt = Math.min(3, (t - (dernier || t)) / 16.67);
    dernier = t;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, toile.width, toile.height);
    ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
    tomber(dt);
    deposer(dt);
    souris.vx *= 0.85; souris.vy *= 0.85;
  }

  const tailler = () => { echelle = Math.min(2, devicePixelRatio || 1); toile.width = Math.round(innerWidth * echelle); toile.height = Math.round(innerHeight * echelle); };
  const bouger = (e: PointerEvent) => { souris.vx = e.clientX - souris.x; souris.vy = e.clientY - souris.y; souris.x = e.clientX; souris.y = e.clientY; };
  const partir = () => { souris.x = souris.y = -999; };
  const lancer = (e: PointerEvent) => {
    for (let i = 0; i < 16; i++) { const a = hasard(0, 6.3), v = hasard(2, 7); flocons.push({ ...flocon(false), x: e.clientX, y: e.clientY, r: hasard(2.5, 7), vx: Math.cos(a) * v, py: Math.sin(a) * v - 2, libre: true }); }
  };
  // Au doigt, la neige ne doit pas continuer à s'écarter d'un endroit déjà quitté
  const lever = (e: PointerEvent) => { if (e.pointerType !== "mouse") partir(); };

  tailler();
  for (let i = 0; i < (petit() ? 60 : 150); i++) flocons.push(flocon(false));
  chercherSols();
  const recherche = window.setInterval(chercherSols, 500);
  addEventListener("resize", tailler);
  addEventListener("pointermove", bouger, { passive: true });
  addEventListener("pointerdown", lancer, { passive: true });
  addEventListener("pointerup", lever, { passive: true });
  addEventListener("pointercancel", lever, { passive: true });
  document.documentElement.addEventListener("pointerleave", partir);
  image = requestAnimationFrame(boucle);

  return () => {
    cancelAnimationFrame(image);
    clearInterval(recherche);
    removeEventListener("resize", tailler);
    removeEventListener("pointermove", bouger);
    removeEventListener("pointerdown", lancer);
    removeEventListener("pointerup", lever);
    removeEventListener("pointercancel", lever);
    document.documentElement.removeEventListener("pointerleave", partir);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, toile.width, toile.height);
  };
}
