"use client";

// ── Statistiques du site : compteur de visiteurs ─────────────
// Données de /api/admin/visits (compteur anonyme, voir /api/visits).
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { Spinner, ErrorNote } from "../ui-bits";
import { TUTORIAL_VIDEOS } from "@/lib/videos";
import { formatDate } from "@/lib/site";
import { Clapperboard, Download, Eye, FileText, Globe2, Monitor, MonitorSmartphone, Smartphone } from "lucide-react";

type Count = { key: string; value: number };
interface VisitStats {
  days: number; visitors: number; previous: number; views: number; today: number; total: number;
  since: string | null;
  series: { day: string; visitors: number; views: number }[];
  pages: Count[]; videos: Count[]; sources: Count[]; devices: Count[];
}

const PERIODS = [
  { days: 1, label: "Aujourd'hui" },
  { days: 7, label: "7 jours" },
  { days: 30, label: "30 jours" },
  { days: 90, label: "90 jours" },
];
const SOURCE_LABELS: Record<string, string> = {
  whatsapp: "WhatsApp", facebook: "Facebook / Instagram", google: "Recherche (Google…)", youtube: "YouTube", autre: "Autres sites", direct: "Accès direct",
};
const DEVICE_LABELS: Record<string, string> = { mobile: "Téléphone", ordinateur: "Ordinateur", tablette: "Tablette" };
const PAGE_LABELS: Record<string, string> = {
  "/": "Accueil", "/videos": "Vidéos de démo", "/telecharger": "Télécharger", "/tarifs": "Tarifs", "/tutoriel": "Tutoriel illustré",
  "/notice": "Notice", "/documents": "Documents", "/fonctionnalites": "Fonctionnalités", "/faq": "FAQ", "/support": "Contact",
};
const nf = new Intl.NumberFormat("fr-FR");
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });

function Ranking({ title, icon: Icon, rows, label, empty, unit = "visiteurs" }: {
  title: string; icon: typeof Eye; rows: Count[]; label: (k: string) => string; empty: string; unit?: string;
}) {
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <section className="min-w-0 rounded-2xl border bg-card p-4 sm:p-5">
      <h3 className="flex items-center gap-2 text-[15px] font-semibold"><Icon className="h-4 w-4 text-orange-600 dark:text-orange-400" aria-hidden="true" />{title}</h3>
      {rows.length ? (
        <ul className="mt-3 space-y-2.5">
          {rows.map((r) => (
            <li key={r.key} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate">{label(r.key)}</span>
                <span className="shrink-0 font-bold tabular-nums" title={`${r.value} ${unit}`}>{nf.format(r.value)}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{total ? Math.round((r.value / total) * 100) : 0} %</span></span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-muted"><div className="h-1.5 rounded-full bg-orange-600 dark:bg-orange-500" style={{ width: `${rows[0].value ? (r.value / rows[0].value) * 100 : 0}%` }} /></div>
            </li>
          ))}
        </ul>
      ) : <p className="py-6 text-center text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}

export function AdminVisits() {
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useQuery<VisitStats>({
    queryKey: ["admin", "visits", days],
    queryFn: () => api.get<VisitStats>(`/api/admin/visits?days=${days}`),
    refetchInterval: 60_000,
  });

  const trend = data && data.previous > 0 && days > 1 ? Math.round(((data.visitors - data.previous) / data.previous) * 100) : null;
  const videoTitle = (slug: string) => TUTORIAL_VIDEOS.find((v) => v.slug === slug)?.title ?? slug;
  const chart = (data?.series ?? []).map((s, i, a) => ({ ...s, label: dayLabel(s.day), last: i === a.length - 1 }));

  return (
    <div className="min-w-0 space-y-5">
      <AdminDownloads />
      <div className="flex flex-wrap items-end justify-between gap-3 border-t pt-5">
        <div>
          <h2 className="text-xl font-extrabold tracking-tight">Statistiques du site</h2>
          <p className="text-xs text-muted-foreground">Compteur anonyme : un visiteur est compté une fois par jour, sans cookie. Les pages d&apos;administration ne sont pas comptées.</p>
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Période">
          {PERIODS.map((p) => (
            <button key={p.days} type="button" aria-pressed={days === p.days} onClick={() => setDays(p.days)}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${days === p.days ? "border-orange-600 bg-orange-600 text-white" : "bg-card hover:bg-secondary"}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorNote message="Impossible de charger le compteur de visites." /> : isLoading || !data ? <Spinner /> : (
        <>
          <section className="grid min-w-0 items-center gap-6 rounded-2xl border bg-card p-5 lg:grid-cols-[260px_1fr]">
            <div>
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground"><Eye className="h-4 w-4" aria-hidden="true" />Visiteurs — {PERIODS.find((p) => p.days === days)?.label.toLowerCase()}</p>
              <p className="mt-1 text-5xl font-extrabold leading-tight tracking-tight tabular-nums">{nf.format(data.visitors)}</p>
              {trend !== null && (
                <p className={`text-sm font-bold ${trend >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-destructive"}`}>{trend >= 0 ? "▲ +" : "▼ "}{trend} % <span className="font-normal text-muted-foreground">vs période précédente</span></p>
              )}
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <dt>Aujourd&apos;hui</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(data.today)}</dd>
                <dt>Pages vues</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(data.views)}</dd>
                <dt>Total</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(data.total)}</dd>
              </dl>
              {data.since && <p className="mt-1 text-xs text-muted-foreground">depuis le {formatDate(data.since)}</p>}
            </div>
            {days > 1 ? (
              <div className="min-w-0">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart} margin={{ top: 4, right: 4, left: -24, bottom: 0 }} barCategoryGap="18%">
                      <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                      <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                      <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                        content={({ active, payload }) => active && payload?.length ? (
                          <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
                            <p className="font-semibold text-popover-foreground">{dayLabel(String(payload[0].payload.day))}</p>
                            <p className="text-muted-foreground">Visiteurs : <b className="text-popover-foreground tabular-nums">{String(payload[0].payload.visitors)}</b></p>
                            <p className="text-muted-foreground">Pages vues : <b className="text-popover-foreground tabular-nums">{String(payload[0].payload.views)}</b></p>
                          </div>
                        ) : null} />
                      <Bar dataKey="visitors" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false}>
                        {chart.map((d) => <Cell key={d.day} className={d.last ? "fill-zinc-800 dark:fill-zinc-200" : "fill-orange-600 dark:fill-orange-500"} />)}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <details className="mt-2 text-xs">
                  <summary className="cursor-pointer text-muted-foreground">Voir le tableau</summary>
                  <table className="mt-2 w-full">
                    <thead><tr className="text-left text-muted-foreground"><th className="py-1">Jour</th><th className="py-1 text-right">Visiteurs</th><th className="py-1 text-right">Pages vues</th></tr></thead>
                    <tbody>{[...data.series].reverse().map((s) => <tr key={s.day}><td className="py-0.5">{dayLabel(s.day)}</td><td className="py-0.5 text-right tabular-nums">{s.visitors}</td><td className="py-0.5 text-right tabular-nums">{s.views}</td></tr>)}</tbody>
                  </table>
                </details>
              </div>
            ) : <p className="text-sm text-muted-foreground">Choisissez 7, 30 ou 90 jours pour voir l&apos;évolution jour par jour.</p>}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <Ranking title="Vidéos les plus regardées depuis le site" icon={Clapperboard} rows={data.videos} label={videoTitle} empty="Aucune vidéo lancée sur cette période." />
            <Ranking title="Pages les plus visitées" icon={FileText} rows={data.pages} label={(k) => PAGE_LABELS[k] ?? k} empty="Aucune visite sur cette période." />
            <Ranking title="D'où viennent les visiteurs" icon={Globe2} rows={data.sources} label={(k) => SOURCE_LABELS[k] ?? k} empty="Aucune visite sur cette période." />
            <Ranking title="Appareils des visiteurs" icon={MonitorSmartphone} rows={data.devices} label={(k) => DEVICE_LABELS[k] ?? k} empty="Aucune visite sur cette période." />
          </div>
        </>
      )}
    </div>
  );
}

// ── Téléchargements des logiciels (GSPP et Ma Cantine Scolaire, PC et Android) ──
// Données de /api/admin/downloads : clics sur les boutons de /telecharger + premiers lancements réels.
type DlBloc = { clics: number; personnes: number; total: number; lancements: number; lancementsTotal: number; versions: Count[] };
interface DlStats {
  days: number; since: string | null;
  blocs: Record<"GSPP:WINDOWS" | "GSPP:ANDROID" | "CANTINE:WINDOWS" | "CANTINE:ANDROID", DlBloc>;
  appareilsGspp: { windows: number; android: number; autre: number };
  series: { day: string; gspp: number; cantine: number }[];
}
const DL_PERIODS = [...PERIODS, { days: 0, label: "Depuis le début" }];
const DL_CARTES = [
  { cle: "GSPP:WINDOWS", nom: "Gestion Scolaire Pro Plus", pf: "Windows (PC)", icon: Monitor, teinte: "from-orange-600 to-orange-500", store: true },
  { cle: "GSPP:ANDROID", nom: "Gestion Scolaire Pro Plus", pf: "Android", icon: Smartphone, teinte: "from-orange-600 to-amber-500", store: false },
  { cle: "CANTINE:WINDOWS", nom: "Ma Cantine Scolaire", pf: "Windows (PC)", icon: Monitor, teinte: "from-emerald-700 to-emerald-600", store: true },
  { cle: "CANTINE:ANDROID", nom: "Ma Cantine Scolaire", pf: "Android", icon: Smartphone, teinte: "from-emerald-700 to-teal-600", store: false },
] as const;

export function AdminDownloads() {
  const [days, setDays] = useState(0);
  const { data, isLoading, error } = useQuery<DlStats>({
    queryKey: ["admin", "downloads", days],
    queryFn: () => api.get<DlStats>(`/api/admin/downloads?days=${days}`),
    refetchInterval: 60_000,
  });
  const libelle = DL_PERIODS.find((p) => p.days === days)?.label.toLowerCase();
  const totalClics = data ? Object.values(data.blocs).reduce((a, b) => a + b.clics, 0) : 0;
  const chart = (data?.series ?? []).map((s) => ({ ...s, label: dayLabel(s.day) }));

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight"><Download className="h-5 w-5 text-orange-600" aria-hidden="true" />Téléchargements des logiciels</h2>
          <p className="text-xs text-muted-foreground">Clics sur les boutons « Télécharger » de la page Télécharger{data?.since ? <> — compteur actif depuis le {formatDate(data.since)}</> : null}. Une même personne le même jour n&apos;est comptée qu&apos;une fois dans « personnes ».</p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Période des téléchargements">
          {DL_PERIODS.map((p) => (
            <button key={p.days} type="button" aria-pressed={days === p.days} onClick={() => setDays(p.days)}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${days === p.days ? "border-orange-600 bg-orange-600 text-white" : "bg-card hover:bg-secondary"}`}>
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {error ? <ErrorNote message="Impossible de charger les téléchargements." /> : isLoading || !data ? <Spinner /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {DL_CARTES.map((c) => {
              const b = data.blocs[c.cle];
              const Icon = c.icon;
              return (
                <section key={c.cle} className="min-w-0 overflow-hidden rounded-2xl border bg-card">
                  <div className={`flex items-center gap-3 bg-gradient-to-r ${c.teinte} px-4 py-3 text-white`}>
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <div className="min-w-0"><p className="truncate text-[13px] font-bold leading-tight">{c.nom}</p><p className="text-xs opacity-90">{c.pf}</p></div>
                  </div>
                  <div className="p-4">
                    <p className="text-xs font-semibold text-muted-foreground">Téléchargements — {libelle}</p>
                    <p className="text-4xl font-extrabold tracking-tight tabular-nums">{nf.format(b.clics)}</p>
                    <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                      <dt>Personnes différentes</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(b.personnes)}</dd>
                      <dt>Total depuis le début</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(b.total)}</dd>
                      <dt title="Appareils qui ont réellement ouvert le logiciel pour la première fois (essai gratuit enregistré)">Premiers lancements</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(b.lancements)}<span className="font-normal text-muted-foreground"> / {nf.format(b.lancementsTotal)}</span></dd>
                    </dl>
                    {b.versions.length > 0 && <p className="mt-2 truncate text-xs text-muted-foreground">Versions : {b.versions.slice(0, 3).map((v) => `${v.key} (${v.value})`).join(" · ")}</p>}
                    {c.store && <p className="mt-2 text-[11px] leading-snug text-muted-foreground">Windows passe par le Microsoft Store : le nombre exact d&apos;installations est dans le Partner Center (Analyses).</p>}
                  </div>
                </section>
              );
            })}
          </div>

          <section className="grid min-w-0 gap-5 rounded-2xl border bg-card p-5 lg:grid-cols-[240px_1fr]">
            <div>
              <p className="text-[13px] font-semibold text-muted-foreground">Tous logiciels — {libelle}</p>
              <p className="text-4xl font-extrabold tracking-tight tabular-nums">{nf.format(totalClics)}</p>
              <p className="mt-3 text-[13px] font-semibold text-muted-foreground">Appareils reliés à un compte en ligne GSPP</p>
              <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted-foreground">
                <dt>PC</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(data.appareilsGspp.windows + data.appareilsGspp.autre)}</dd>
                <dt>Android</dt><dd className="text-right font-bold text-foreground tabular-nums">{nf.format(data.appareilsGspp.android)}</dd>
              </dl>
              <p className="mt-3 flex items-center gap-3 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-orange-600" />GSPP</span><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-700" />Cantine</span></p>
            </div>
            <div className="min-w-0">
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart} margin={{ top: 4, right: 4, left: -24, bottom: 0 }} barCategoryGap="18%">
                    <XAxis dataKey="label" tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                    <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                    <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                      content={({ active, payload }) => active && payload?.length ? (
                        <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
                          <p className="font-semibold text-popover-foreground">{dayLabel(String(payload[0].payload.day))}</p>
                          <p className="text-muted-foreground">GSPP : <b className="text-popover-foreground tabular-nums">{String(payload[0].payload.gspp)}</b></p>
                          <p className="text-muted-foreground">Cantine : <b className="text-popover-foreground tabular-nums">{String(payload[0].payload.cantine)}</b></p>
                        </div>
                      ) : null} />
                    <Bar dataKey="gspp" stackId="t" className="fill-orange-600" maxBarSize={28} isAnimationActive={false} />
                    <Bar dataKey="cantine" stackId="t" className="fill-emerald-700" radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Téléchargements par jour ({chart.length} derniers jours).</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
