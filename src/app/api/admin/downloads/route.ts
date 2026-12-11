import { db } from "@/lib/db";
import { ok, handle } from "@/lib/api-helpers";
import { requireAdmin } from "@/lib/auth";

const DAY = 86_400_000;
const PERIODS = [1, 7, 30, 90, 0] as const; // 0 = depuis le début
const CLES = ["GSPP:WINDOWS", "GSPP:ANDROID", "CANTINE:WINDOWS", "CANTINE:ANDROID"] as const;
type Cle = (typeof CLES)[number];
type Bloc = { clics: number; personnes: number; total: number; lancements: number; lancementsTotal: number; versions: { key: string; value: number }[] };

// GET /api/admin/downloads?days=30 — téléchargements des logiciels (clics sur la page /telecharger)
// + premiers lancements réels (journal TRIAL_START envoyé par les logiciels installés).
export async function GET(req: Request) {
  return handle(async () => {
    await requireAdmin(req);
    const asked = Number(new URL(req.url).searchParams.get("days"));
    const days = (PERIODS as readonly number[]).includes(asked) ? asked : 30;
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const start = days ? new Date(today.getTime() - (days - 1) * DAY) : new Date(0);

    const [dl, essais, appareils, premier] = await Promise.all([
      db.activityLog.findMany({ where: { action: "DOWNLOAD" }, select: { details: true, createdAt: true } }),
      db.activityLog.findMany({ where: { action: "TRIAL_START" }, select: { details: true, createdAt: true } }),
      db.gsppAppareil.groupBy({ by: ["plateforme"], _count: { _all: true } }),
      db.activityLog.findFirst({ where: { action: "DOWNLOAD" }, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ]);

    const blocs = Object.fromEntries(CLES.map((k) => [k, { clics: 0, personnes: 0, total: 0, lancements: 0, lancementsTotal: 0, versions: [] }])) as unknown as Record<Cle, Bloc>;
    const gens = new Map<Cle, Set<string>>(); const vers = new Map<Cle, Map<string, number>>();
    for (const r of dl) {
      const [p, pl, v, qui] = (r.details ?? "").split(":");
      const k = `${p}:${pl}` as Cle; if (!blocs[k]) continue;
      blocs[k].total++;
      if (r.createdAt < start) continue;
      blocs[k].clics++;
      if (!gens.has(k)) gens.set(k, new Set()); gens.get(k)!.add(`${r.createdAt.toISOString().slice(0, 10)}|${qui}`);
      if (v) { if (!vers.has(k)) vers.set(k, new Map()); vers.get(k)!.set(v, (vers.get(k)!.get(v) ?? 0) + 1); }
    }
    for (const k of CLES) {
      blocs[k].personnes = gens.get(k)?.size ?? 0;
      blocs[k].versions = [...(vers.get(k) ?? new Map())].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value);
    }
    // Premiers lancements : détails = PRODUIT:PC|ANDROID:empreinte (un appareil = une ligne)
    for (const r of essais) {
      const [p, pl] = (r.details ?? "").split(":");
      const k = `${p}:${pl === "PC" ? "WINDOWS" : pl}` as Cle; if (!blocs[k]) continue;
      blocs[k].lancementsTotal++;
      if (r.createdAt >= start) blocs[k].lancements++;
    }
    const comptes = { windows: 0, android: 0, autre: 0 };
    for (const a of appareils) {
      const pl = (a.plateforme ?? "").toUpperCase();
      if (pl.includes("ANDROID")) comptes.android += a._count._all; else if (pl) comptes.windows += a._count._all; else comptes.autre += a._count._all;
    }

    // Série jour par jour (30 derniers jours max affichés)
    const n = days === 0 || days > 90 ? 90 : days;
    const s0 = new Date(today.getTime() - (n - 1) * DAY);
    const series = Array.from({ length: n }, (_, i) => ({ day: new Date(s0.getTime() + i * DAY).toISOString().slice(0, 10), gspp: 0, cantine: 0 }));
    for (const r of dl) {
      const i = Math.floor((r.createdAt.getTime() - s0.getTime()) / DAY);
      if (!series[i]) continue;
      if ((r.details ?? "").startsWith("CANTINE")) series[i].cantine++; else series[i].gspp++;
    }

    return ok({ days, blocs, appareilsGspp: comptes, since: premier?.createdAt ?? null, series });
  });
}
