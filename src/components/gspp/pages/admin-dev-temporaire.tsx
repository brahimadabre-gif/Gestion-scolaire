"use client";

// ── Comptes développeur temporaires (20/12/2026) ─────────────
// Données de /api/admin/dev-temporaire. Le mot de passe n'est affiché qu'une fois, à la création.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, KeyRound, Loader2, ShieldAlert, Timer, Trash2, Wrench } from "lucide-react";
import { api } from "../api";
import { Spinner, ErrorNote } from "../ui-bits";

interface Compte { id: string; username: string; expireLe: string; appareil: string | null; utiliseLe: string | null; revoqueLe: string | null; note: string | null; createdAt: string }
interface Liste { comptes: Compte[]; signature: boolean }
interface Cree { id: string; username: string; motDePasse: string; expireLe: string }

const DUREES = [
  { m: 5, label: "5 min" }, { m: 15, label: "15 min" }, { m: 30, label: "30 min" },
  { m: 60, label: "1 h" }, { m: 240, label: "4 h" }, { m: 1440, label: "1 jour" },
];
const dateHeure = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function reste(ms: number) {
  if (ms <= 0) return "expiré";
  const s = Math.floor(ms / 1000), j = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return j ? `${j} j ${h} h` : h ? `${h} h ${m} min` : m ? `${m} min ${s % 60} s` : `${s % 60} s`;
}

function etatDe(c: Compte, now: number) {
  if (c.revoqueLe) return { t: "Révoqué", cl: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };
  if (new Date(c.expireLe).getTime() <= now) return { t: "Expiré", cl: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300" };
  return c.utiliseLe ? { t: "Utilisé", cl: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300" } : { t: "En attente", cl: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" };
}

export function AdminDevTemporaire() {
  const qc = useQueryClient();
  const [minutes, setMinutes] = useState(15);
  const [libre, setLibre] = useState("");
  const [note, setNote] = useState("");
  const [cree, setCree] = useState<Cree | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const { data, isLoading, error } = useQuery<Liste>({ queryKey: ["admin", "dev-temporaire"], queryFn: () => api.get<Liste>("/api/admin/dev-temporaire"), refetchInterval: 30_000 });
  const duree = libre ? Math.round(Number(libre)) : minutes;
  const creer = useMutation({
    mutationFn: () => api.post<Cree>("/api/admin/dev-temporaire", { minutes: duree, note: note || null }),
    onSuccess: (r) => { setCree(r); setNote(""); qc.invalidateQueries({ queryKey: ["admin", "dev-temporaire"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const revoquer = useMutation({
    mutationFn: (id: string) => api.delete(`/api/admin/dev-temporaire/${id}`),
    onSuccess: () => { toast.success("Compte révoqué."); qc.invalidateQueries({ queryKey: ["admin", "dev-temporaire"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const copier = async (v: string, quoi: string) => { try { await navigator.clipboard.writeText(v); toast.success(quoi + " copié."); } catch { toast.error("Copie impossible dans ce navigateur."); } };
  const dureeOk = Number.isFinite(duree) && duree >= 1 && duree <= 10080;

  return (
    <div className="min-w-0 space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-extrabold tracking-tight"><Wrench className="h-5 w-5 text-orange-600" aria-hidden="true" />Comptes développeur temporaires</h2>
        <p className="text-xs text-muted-foreground">Un identifiant et un mot de passe valables pour la durée choisie, dans Gestion Scolaire Pro Plus (PC et Android). La première connexion demande Internet ; ensuite le logiciel se déconnecte tout seul à l&apos;heure de fin, même hors ligne. Un compte ne sert que sur le premier appareil qui l&apos;utilise.</p>
      </div>

      {data && !data.signature ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />La clé de signature n&apos;est pas encore installée sur le site : la création est désactivée.
        </div>
      ) : null}

      <div className="rounded-2xl border bg-card p-5">
        <p className="text-sm font-bold">Durée de validité</p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5" role="group" aria-label="Durée de validité">
          {DUREES.map((d) => (
            <button key={d.m} type="button" aria-pressed={!libre && minutes === d.m} onClick={() => { setMinutes(d.m); setLibre(""); }}
              className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold ${!libre && minutes === d.m ? "border-orange-600 bg-orange-600 text-white" : "bg-card hover:bg-secondary"}`}>{d.label}</button>
          ))}
          <label className="ml-1 flex items-center gap-1.5 text-[13px] text-muted-foreground">ou
            <input type="number" min={1} max={10080} inputMode="numeric" value={libre} onChange={(e) => setLibre(e.target.value)} placeholder="minutes" aria-label="Durée libre en minutes"
              className="w-24 rounded-lg border bg-background px-2.5 py-1.5 text-[13px] text-foreground" />min
          </label>
        </div>
        <label className="mt-3 block text-sm font-bold" htmlFor="devNote">Note (facultatif)</label>
        <input id="devNote" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder="Ex. : dépannage EPP Les Palmiers"
          className="mt-1 w-full max-w-md rounded-lg border bg-background px-3 py-2 text-sm" />
        <div className="mt-4">
          <button type="button" disabled={!dureeOk || creer.isPending || (data && !data.signature)} onClick={() => creer.mutate()}
            className="inline-flex items-center gap-2 rounded-full bg-orange-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50">
            {creer.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}Générer le compte ({dureeOk ? (duree >= 60 && duree % 60 === 0 ? duree / 60 + " h" : duree + " min") : "durée invalide"})
          </button>
        </div>

        {cree ? (
          <div className="mt-4 rounded-xl border-2 border-emerald-500 bg-emerald-50 p-4 dark:bg-emerald-950/40" role="status">
            <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">Compte créé — notez le mot de passe maintenant : il ne sera plus affiché.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[["Nom d'utilisateur", cree.username], ["Mot de passe", cree.motDePasse]].map(([l, v]) => (
                <div key={l} className="flex items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2">
                  <div><p className="text-[11px] font-semibold text-muted-foreground">{l}</p><p className="font-mono text-base font-bold tracking-wide">{v}</p></div>
                  <button type="button" onClick={() => copier(v, l)} className="rounded-lg border p-2 hover:bg-secondary" aria-label={`Copier ${l}`}><Copy className="h-4 w-4" aria-hidden="true" /></button>
                </div>
              ))}
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-200"><Timer className="h-3.5 w-3.5" aria-hidden="true" />Valable jusqu&apos;au {dateHeure(cree.expireLe)} — reste {reste(new Date(cree.expireLe).getTime() - now)}</p>
            <button type="button" onClick={() => setCree(null)} className="mt-2 text-xs font-semibold underline">Masquer</button>
          </div>
        ) : null}
      </div>

      <div className="rounded-2xl border bg-card p-5">
        <p className="text-sm font-bold">Comptes créés</p>
        {error ? <ErrorNote message="Impossible de charger les comptes." /> : isLoading || !data ? <Spinner /> : !data.comptes.length ? (
          <p className="mt-2 text-sm text-muted-foreground">Aucun compte temporaire pour l&apos;instant.</p>
        ) : (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs text-muted-foreground"><th className="py-2 pr-3">Identifiant</th><th className="pr-3">État</th><th className="pr-3">Fin de validité</th><th className="pr-3">Utilisé le</th><th className="pr-3">Note</th><th /></tr></thead>
              <tbody>
                {data.comptes.map((c) => {
                  const e = etatDe(c, now); const actif = !c.revoqueLe && new Date(c.expireLe).getTime() > now;
                  return (
                    <tr key={c.id} className="border-t">
                      <td className="py-2 pr-3 font-mono font-bold">{c.username}</td>
                      <td className="pr-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${e.cl}`}>{e.t}</span></td>
                      <td className="pr-3">{dateHeure(c.expireLe)}{actif ? <span className="ml-1.5 text-xs font-semibold text-orange-600">({reste(new Date(c.expireLe).getTime() - now)})</span> : null}</td>
                      <td className="pr-3">{c.utiliseLe ? dateHeure(c.utiliseLe) : "—"}</td>
                      <td className="max-w-[200px] truncate pr-3 text-muted-foreground">{c.note || "—"}</td>
                      <td className="text-right">{actif ? (
                        <button type="button" onClick={() => revoquer.mutate(c.id)} disabled={revoquer.isPending} className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1 text-xs font-bold text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-950/40">
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />Révoquer</button>) : null}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
