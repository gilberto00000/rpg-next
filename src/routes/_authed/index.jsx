import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CalendarClock, Compass, Dices, Plus, Scroll, Sparkles, Users } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useMyCharacters, useTableList } from "@/hooks/useTableData";
import { StatTile } from "@/components/dashboard/StatTile";
import { TableCard } from "@/components/dashboard/TableCard";
import { CharacterCard } from "@/components/character/CharacterCard";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/")({
  head: () => ({ meta: [{ title: "Dashboard — RPG Manager" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { user } = useAuth();
  const { data: tables = [], isLoading: loadingTables } = useTableList();
  const { data: characters = [] } = useMyCharacters();
  const { data: sessions = [] } = useQuery({
    queryKey: ["sessions", "dashboard"],
    queryFn: () => base44.entities.GameSession.list({ sort: "-created_date", limit: 60 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
  });

  const firstName = (user?.full_name || "").split(" ")[0] || "aventureiro";
  const active = tables.filter((table) => !table.archived);
  const mastered = active.filter((table) => table.created_by_id === user?.id);
  const playing = active.filter((table) => table.created_by_id !== user?.id);
  const mine = characters.filter((character) => !character.archived);
  const pendingApproval = mine.filter((character) => character.status === "pending");
  const toReview = characters.filter((character) => character.status === "pending" && character.gm_id === user?.id);
  const upcoming = sessions
    .filter((session) => session.status === "scheduled" && session.scheduled_at)
    .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
  const activeSession = sessions.find((session) => session.status === "active");
  const next = upcoming[0];

  return (
    <div className="space-y-8">
      <header className="relative overflow-hidden rounded-2xl border border-border/70 p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(90%_120%_at_15%_0%,hsl(264_45%_50%/0.22),transparent_65%)]" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">salão do mestre</p>
            <h1 className="mt-2 font-display text-4xl leading-none text-foreground sm:text-5xl">
              Bem-vindo, {firstName}.
            </h1>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">
              Sua próxima aventura começa aqui. Suas campanhas, fichas e rolagens em um só lugar — do primeiro
              personagem ao combate final.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to="/tables">
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Nova mesa
              </Button>
            </Link>
            <Link to="/characters/new">
              <Button variant="outline" className="gap-2">
                <Scroll className="h-4 w-4" /> Novo personagem
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {loadingTables ? (
        <LoadingBlock label="Reunindo suas campanhas…" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatTile label="Minhas mesas" value={active.length} hint={`${mastered.length} como mestre`} icon={Dices} />
            <StatTile label="Personagens" value={mine.length} hint={`${pendingApproval.length} aguardando aprovação`} icon={Users} />
            <StatTile
              label="Próxima sessão"
              value={next ? new Date(next.scheduled_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }) : "—"}
              hint={next ? next.table_name : "nada agendado"}
              icon={CalendarClock}
            />
            <StatTile
              label="Fichas para revisar"
              value={toReview.length}
              hint={toReview.length ? "como mestre" : "tudo em dia"}
              icon={Compass}
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
            <section className="space-y-4">
              <div className="flex items-end justify-between">
                <h2 className="font-display text-2xl text-foreground">Minhas mesas</h2>
                <Link to="/tables" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  ver todas <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              {active.length === 0 ? (
                <div className="panel flex flex-col items-start gap-3 p-6">
                  <p className="font-display text-xl text-foreground">Nenhuma campanha ainda</p>
                  <p className="text-sm text-muted-foreground">
                    Crie sua primeira mesa escolhendo um dos oito gêneros — as regras já vêm prontas.
                  </p>
                  <Link to="/tables">
                    <Button className="gap-2">
                      <Plus className="h-4 w-4" /> Criar mesa
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {active.slice(0, 4).map((table) => (
                    <TableCard key={table.id} table={table} to="/tables/$tableId" params={{ tableId: table.id }} />
                  ))}
                </div>
              )}

              <div className="flex items-end justify-between pt-2">
                <h2 className="font-display text-2xl text-foreground">Meus personagens</h2>
                <Link to="/characters" className="flex items-center gap-1 text-xs text-primary hover:underline">
                  ver todos <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              {mine.length === 0 ? (
                <div className="panel p-6 text-sm text-muted-foreground">
                  Você ainda não tem fichas. O assistente guia cada etapa, mesmo se for sua primeira campanha.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {mine.slice(0, 4).map((character) => (
                    <CharacterCard
                      key={character.id}
                      character={character}
                      rules={tables.find((table) => table.id === character.table_id)?.rules}
                    />
                  ))}
                </div>
              )}
            </section>

            <aside className="space-y-4">
              <div className="panel grain relative overflow-hidden p-5">
                <p className="eyebrow">{activeSession ? "sessão em andamento" : "próxima sessão"}</p>
                <h3 className="mt-3 font-display text-2xl leading-tight text-foreground">
                  {activeSession?.title || next?.title || "Nenhuma sessão marcada"}
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  {activeSession?.table_name || next?.table_name || "Combine o próximo encontro com o grupo."}
                </p>
                {next?.scheduled_at && (
                  <p className="mt-4 flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm text-primary">
                    <CalendarClock className="h-4 w-4" />
                    {new Date(next.scheduled_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                )}
                {next && (
                  <Link
                    to="/tables/$tableId/session"
                    params={{ tableId: next.table_id }}
                    className="mt-3 flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm text-foreground transition-colors hover:border-primary/50"
                  >
                    abrir sessão <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>

              {toReview.length > 0 && (
                <div className="panel border-yellow-500/30 p-5">
                  <p className="eyebrow text-yellow-500">aguardando sua aprovação</p>
                  <div className="mt-3 space-y-2">
                    {toReview.slice(0, 4).map((character) => (
                      <Link
                        key={character.id}
                        to="/characters/$characterId"
                        params={{ characterId: character.id }}
                        className="flex items-center justify-between text-sm text-foreground hover:text-primary"
                      >
                        {character.name}
                        <span className="font-mono text-[10px] text-muted-foreground">{character.table_name}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="panel p-5">
                <p className="eyebrow">primeiros passos</p>
                <ul className="mt-4 space-y-3 text-sm">
                  {[
                    "Crie uma mesa e escolha um dos oito gêneros",
                    "Compartilhe o código de convite com o grupo",
                    "Monte a ficha no assistente e role os dados",
                  ].map((step, index) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-primary/40 font-mono text-[10px] text-primary">
                        {index + 1}
                      </span>
                      <span className="text-muted-foreground">{step}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-4 flex items-start gap-2 border-t border-border/60 pt-3 text-[11px] leading-relaxed text-muted-foreground">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/70" />
                  Novo no RPG? Cada sistema traz regras prontas — você não precisa conhecer nenhum livro para começar.
                </p>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}