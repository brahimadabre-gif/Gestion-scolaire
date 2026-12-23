// ── Période de la neige de Noël ──────────────────────────────
// À l'heure d'Abidjan (UTC). Le 3 janvier 2027 à 0 h, la neige s'arrête toute seule
// et le site redevient normal, sans nouvelle mise en ligne.
export const NOEL_DEBUT = Date.UTC(2026, 11, 20);
export const NOEL_FIN = Date.UTC(2027, 0, 3);

export function periodeDeNoel(maintenant = Date.now()) {
  return maintenant >= NOEL_DEBUT && maintenant < NOEL_FIN;
}
