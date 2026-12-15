import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, PenLine } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, memberIdsOf, useJournal, useSessions, useTable } from "@/hooks/useTableData";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/journal")({
  component: JournalPage,
});

function JournalPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: entries = [] } = useJournal(tableId);
  const { data: sessions = [] } = useSessions(tableId);
  const [form, setForm] = useState({ title: "", body: "", visibility: "players", session_id: "" });

  const gm = isGm(table, user?.id);

  const create = useMutation({
    mutationFn: () =>
      base44.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: memberIdsOf(table),
        session_id: form.session_id,
        title: form.title.trim(),
        body: form.body.trim(),
        kind: "event",
        visibility: form.visibility,
        author_name: gm ? table.gm_name || "Mestre" : user?.full_name || "Jogador",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["journal", tableId] });
      setForm({ title: "", body: "", visibility: "players", session_id: "" });
      toast.success("Acontecimento registrado.");
    },
    onError: () => toast.error("Não foi possível registrar."),
  });

  if (isLoading || !table) return <LoadingBlock />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section>
        <h2 className="mb-3 font-display text-xl text-foreground">Diário da campanha</h2>
        <div className="relative space-y-3 border-l border-border/70 pl-5">
          {entries.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhum acontecimento registrado ainda.</p>
          )}
          {entries.map((entry) => (
            <article key={entry.id} className="relative rounded-xl border border-border/70 bg-card/60 p-4">
              <span className="absolute -left-[26px] top-5 h-2 w-2 rounded-full bg-primary/70" />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-display text-lg leading-tight text-foreground">{entry.title}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {entry.author_name} ·{" "}
                    {new Date(entry.created_date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
                <span
                  className={`flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${
                    entry.visibility === "gm" ? "border-purple-500/40 text-purple-400" : "border-border text-muted-foreground"
                  }`}
                >
                  {entry.visibility === "gm" ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {entry.visibility === "gm" ? "mestre" : "grupo"}
                </span>
              </div>
              {entry.body && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{entry.body}</p>}
              {entry.kind !== "event" && (
                <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-primary/80">{entry.kind}</p>
              )}
            </article>
          ))}
        </div>
      </section>

      <aside className="space-y-4">
        <div className="panel p-5">
          <p className="eyebrow">registrar acontecimento</p>
          <div className="mt-3 space-y-2.5">
            <input
              className="arcane-field"
              placeholder="Título"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              maxLength={120}
            />
            <textarea
              className="arcane-field min-h-[100px]"
              placeholder="O que aconteceu nesta sessão?"
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              maxLength={2000}
            />
            <select
              className="arcane-field"
              value={form.session_id}
              onChange={(event) => setForm({ ...form, session_id: event.target.value })}
            >
              <option value="">Sem sessão vinculada</option>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.title}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              {[
                ["players", "Visível ao grupo"],
                ["gm", "Só o mestre"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setForm({ ...form, visibility: value })}
                  className={`flex-1 rounded-lg border px-2 py-1.5 text-xs transition-colors ${
                    form.visibility === value ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Button className="w-full gap-2" disabled={!form.title.trim() || create.isPending} onClick={() => create.mutate()}>
              <PenLine className="h-4 w-4" /> Registrar
            </Button>
          </div>
        </div>
        <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
          Notas marcadas como “só o mestre” não aparecem para os jogadores — use-as para segredos da campanha.
        </p>
      </aside>
    </div>
  );
}