import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Play, Plus, Square, Trophy } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, memberIdsOf, tableContent, useSessions, useTable, useTableCharacters } from "@/hooks/useTableData";
import { LoadingBlock } from "@/components/common/Primitives";
import { Field } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/session")({
  component: SessionPage,
});

function SessionPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: sessions = [] } = useSessions(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);

  const [form, setForm] = useState({ title: "", description: "", scheduled_at: "", scenario_name: "" });
  const [xp, setXp] = useState(50);

  const gm = isGm(table, user?.id);
  const scenarios = tableContent(table, "scenarios");
  const active = sessions.find((session) => session.status === "active");
  const scheduled = sessions.filter((session) => session.status === "scheduled");
  const closed = sessions.filter((session) => session.status === "closed");
  const approved = characters.filter((character) => character.status === "approved" && !character.archived);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["sessions", tableId] });
    queryClient.invalidateQueries({ queryKey: ["table", tableId] });
    queryClient.invalidateQueries({ queryKey: ["journal", tableId] });
    queryClient.invalidateQueries({ queryKey: ["characters"] });
  };

  const createSession = useMutation({
    mutationFn: () =>
      base44.entities.GameSession.create({
        table_id: table.id,
        table_name: table.name,
        gm_id: table.created_by_id,
        member_ids: memberIdsOf(table),
        title: form.title.trim() || `Sessão ${sessions.length + 1}`,
        description: form.description,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : "",
        status: "scheduled",
        scenario_name: form.scenario_name || table.current_scenario || "",
        xp_awarded: 0,
        summary: "",
        log: [],
      }),
    onSuccess: (session) => {
      base44.entities.GameTable.update(table.id, { next_session_at: session.scheduled_at || "" }).then(refresh);
      setForm({ title: "", description: "", scheduled_at: "", scenario_name: "" });
      toast.success("Sessão agendada.");
    },
    onError: () => toast.error("Não foi possível agendar a sessão."),
  });

  const startSession = useMutation({
    mutationFn: async (session) => {
      await base44.entities.GameSession.update(session.id, { status: "active" });
      await base44.entities.GameTable.update(table.id, {
        active_session_id: session.id,
        current_scenario: session.scenario_name || table.current_scenario || "",
      });
    },
    onSuccess: () => {
      refresh();
      toast.success("Sessão iniciada.");
    },
  });

  const endSession = useMutation({
    mutationFn: async (session) => {
      await base44.entities.GameSession.update(session.id, { status: "closed" });
      await base44.entities.GameTable.update(table.id, { active_session_id: "" });
      await base44.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: memberIdsOf(table),
        session_id: session.id,
        title: `Fim da sessão — ${session.title}`,
        body: "Sessão encerrada pelo mestre.",
        kind: "event",
        visibility: "players",
        author_name: table.gm_name || "Mestre",
      });
    },
    onSuccess: () => {
      refresh();
      toast.success("Sessão encerrada.");
    },
  });

  const awardXp = useMutation({
    mutationFn: async () => {
      await Promise.all(
        approved.map((character) =>
          base44.entities.Character.update(character.id, { xp: (character.xp || 0) + Number(xp) }),
        ),
      );
      await base44.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: memberIdsOf(table),
        session_id: active?.id || "",
        title: `${xp} pontos de experiência`,
        body: `O mestre distribuiu ${xp} XP para ${approved.length} personagem(ns).`,
        kind: "xp",
        visibility: "players",
        author_name: table.gm_name || "Mestre",
      });
    },
    onSuccess: () => {
      refresh();
      toast.success("Experiência distribuída.");
    },
  });

  if (isLoading || !table) return <LoadingBlock />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
      <div className="space-y-6">
        {active ? (
          <section className="panel border-primary/40 p-5">
            <p className="eyebrow text-primary">em andamento</p>
            <h2 className="mt-2 font-display text-2xl text-foreground">{active.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {active.scenario_name || "Sem cenário definido"} · {approved.length} personagens presentes
            </p>
            {gm && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    className="arcane-field w-24"
                    value={xp}
                    onChange={(event) => setXp(event.target.value)}
                  />
                  <Button variant="outline" className="gap-2" onClick={() => awardXp.mutate()} disabled={approved.length === 0}>
                    <Trophy className="h-4 w-4" /> distribuir XP
                  </Button>
                </div>
                <Button variant="destructive" className="gap-2" onClick={() => endSession.mutate(active)}>
                  <Square className="h-4 w-4" /> encerrar sessão
                </Button>
              </div>
            )}
          </section>
        ) : (
          <section className="panel p-5">
            <p className="eyebrow">agendar sessão</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label="Título">
                <input
                  className="arcane-field"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                  placeholder="Sessão 7 — O salão dos espelhos"
                />
              </Field>
              <Field label="Data e hora">
                <input
                  type="datetime-local"
                  className="arcane-field"
                  value={form.scheduled_at}
                  onChange={(event) => setForm({ ...form, scheduled_at: event.target.value })}
                />
              </Field>
              <Field label="Cenário inicial">
                <select
                  className="arcane-field"
                  value={form.scenario_name}
                  onChange={(event) => setForm({ ...form, scenario_name: event.target.value })}
                >
                  <option value="">Definir depois</option>
                  {scenarios.map((scenario) => (
                    <option key={scenario.id} value={scenario.name}>
                      {scenario.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Descrição">
                <input
                  className="arcane-field"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  placeholder="O que o grupo deve esperar"
                />
              </Field>
            </div>
            <Button className="mt-3 gap-2" onClick={() => createSession.mutate()} disabled={!gm || createSession.isPending}>
              <Plus className="h-4 w-4" /> Agendar
            </Button>
            {!gm && <p className="mt-2 text-[11px] text-muted-foreground">Apenas o mestre agenda e conduz sessões.</p>}
          </section>
        )}

        <section>
          <p className="eyebrow mb-3">sessões agendadas</p>
          <div className="panel divide-y divide-border/60">
            {scheduled.length === 0 && <p className="p-5 text-sm text-muted-foreground">Nenhuma sessão agendada.</p>}
            {scheduled.map((session) => (
              <div key={session.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-sm text-foreground">{session.title}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <CalendarClock className="h-3.5 w-3.5" />
                    {session.scheduled_at
                      ? new Date(session.scheduled_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
                      : "sem data"}
                    {session.scenario_name ? ` · ${session.scenario_name}` : ""}
                  </p>
                </div>
                {gm && !active && (
                  <Button size="sm" className="gap-1.5" onClick={() => startSession.mutate(session)}>
                    <Play className="h-3.5 w-3.5" /> iniciar
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="panel p-5">
          <p className="eyebrow">presentes</p>
          <div className="mt-3 space-y-2">
            {approved.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma ficha aprovada.</p>}
            {approved.map((character) => (
              <div key={character.id} className="flex items-center justify-between text-sm">
                <span className="text-foreground">{character.name}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{character.owner_name}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="panel p-5">
          <p className="eyebrow">sessões anteriores</p>
          <div className="mt-3 space-y-2">
            {closed.length === 0 && <p className="text-sm text-muted-foreground">A primeira sessão ainda está por vir.</p>}
            {closed.slice(0, 6).map((session) => (
              <div key={session.id} className="text-sm">
                <p className="text-foreground">{session.title}</p>
                <p className="text-[11px] text-muted-foreground">
                  {session.scenario_name || "sem cenário"} · {session.xp_awarded || 0} XP
                </p>
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}