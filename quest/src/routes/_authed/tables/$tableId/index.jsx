import { Link, createFileRoute } from "@tanstack/react-router";
import { BookOpen, CalendarClock, ChevronRight, Dices, Map, Swords, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isGm, useJournal, useSessions, useTable, useTableCharacters } from "@/hooks/useTableData";
import { genreByKey } from "@/lib/genres";
import { LoadingBlock } from "@/components/common/Primitives";
import { CharacterCard } from "@/components/character/CharacterCard";

export const Route = createFileRoute("/_authed/tables/$tableId/")({
  component: TableOverview,
});

function TableOverview() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const { data: table, isLoading } = useTable(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);
  const { data: sessions = [] } = useSessions(tableId);
  const { data: journal = [] } = useJournal(tableId);

  if (isLoading || !table) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const genre = genreByKey(table.genre);
  const approved = characters.filter((character) => character.status === "approved" && !character.archived);
  const pending = characters.filter((character) => character.status === "pending");
  const upcoming = sessions.find((session) => session.status === "scheduled");
  const active = sessions.find((session) => session.status === "active");

  return (
    <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
      <div className="space-y-6">
        <section className="panel p-5">
          <p className="eyebrow">a campanha</p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {table.description || "Sem descrição — o mestre ainda não contou o que esperar desta campanha."}
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border/60 pt-4 text-xs sm:grid-cols-4">
            <div>
              <p className="eyebrow">sistema</p>
              <p className="mt-1 text-foreground">{table.system_name}</p>
            </div>
            <div>
              <p className="eyebrow">resolução</p>
              <p className="mt-1 text-foreground">{genre.resolution}</p>
            </div>
            <div>
              <p className="eyebrow">participantes</p>
              <p className="mt-1 text-foreground">{(table.members || []).length + 1}</p>
            </div>
            <div>
              <p className="eyebrow">cenário atual</p>
              <p className="mt-1 text-foreground">{table.current_scenario || "—"}</p>
            </div>
          </div>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">O grupo</h2>
            <Link to="/tables/$tableId/characters" params={{ tableId }} className="flex items-center gap-1 text-xs text-primary hover:underline">
              personagens <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
          {approved.length === 0 ? (
            <div className="panel p-6 text-sm text-muted-foreground">
              Nenhuma ficha aprovada ainda. {gm ? "Convide jogadores e aprove as fichas enviadas." : "Crie seu personagem para entrar na história."}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {approved.slice(0, 4).map((character) => (
                <CharacterCard key={character.id} character={character} rules={table.rules} />
              ))}
            </div>
          )}
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-xl text-foreground">Últimos acontecimentos</h2>
            <Link to="/tables/$tableId/journal" params={{ tableId }} className="flex items-center gap-1 text-xs text-primary hover:underline">
              diário <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="panel divide-y divide-border/60">
            {journal.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">O diário começa na primeira sessão.</p>
            ) : (
              journal.slice(0, 4).map((entry) => (
                <div key={entry.id} className="flex gap-3 p-4">
                  <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-primary/70" />
                  <div>
                    <p className="text-sm text-foreground">{entry.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{entry.body}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <div className="panel grain relative overflow-hidden p-5">
          <p className="eyebrow">{active ? "sessão em andamento" : "próxima sessão"}</p>
          <h3 className="mt-3 font-display text-2xl leading-tight text-foreground">
            {active?.title || upcoming?.title || "Nenhuma sessão marcada"}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {active?.scenario_name || upcoming?.scenario_name || "Combine o próximo encontro com o grupo."}
          </p>
          {upcoming?.scheduled_at && (
            <p className="mt-4 flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-sm text-primary">
              <CalendarClock className="h-4 w-4" />
              {new Date(upcoming.scheduled_at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
            </p>
          )}
          <Link
            to="/tables/$tableId/session"
            params={{ tableId }}
            className="mt-4 flex items-center justify-between rounded-xl border border-border px-3 py-2 text-sm text-foreground transition-colors hover:border-primary/50"
          >
            abrir sessão <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="panel p-5">
          <p className="eyebrow">atalhos</p>
          <div className="mt-3 space-y-2">
            {[
              { to: "/tables/$tableId/dice", label: "Rolar dados", icon: Dices },
              { to: "/tables/$tableId/combat", label: "Combate", icon: Swords },
              { to: "/tables/$tableId/scenarios", label: "Cenários", icon: Map },
              { to: "/tables/$tableId/players", label: "Jogadores e convites", icon: Users },
            ].map((shortcut) => {
              const Icon = shortcut.icon;
              return (
                <Link
                  key={shortcut.to}
                  to={shortcut.to}
                  params={{ tableId }}
                  className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground"
                >
                  <Icon className="h-4 w-4 text-primary/80" />
                  {shortcut.label}
                </Link>
              );
            })}
          </div>
        </div>

        {pending.length > 0 && (
          <div className="panel border-yellow-500/30 p-5">
            <p className="eyebrow text-yellow-500">aguardando aprovação</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {pending.length} {pending.length === 1 ? "ficha espera" : "fichas esperam"} revisão do mestre.
            </p>
            <Link to="/tables/$tableId/characters" params={{ tableId }} className="mt-3 inline-flex text-xs text-primary hover:underline">
              revisar fichas
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}