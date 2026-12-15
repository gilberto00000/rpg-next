import { Link, createFileRoute } from "@tanstack/react-router";
import { Plus, Users } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useTableList } from "@/hooks/useTableData";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, LoadingBlock } from "@/components/common/Primitives";
import { TableCard } from "@/components/dashboard/TableCard";
import { CreateTableDialog } from "@/components/table/CreateTableDialog";
import { JoinTableDialog } from "@/components/table/JoinTableDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/")({
  head: () => ({ meta: [{ title: "Minhas mesas — RPG Manager" }] }),
  validateSearch: (search) => ({ code: search.code || undefined }),
  component: TablesPage,
});

function TablesPage() {
  const { user } = useAuth();
  const { code } = Route.useSearch();
  const { data: tables = [], isLoading } = useTableList();

  const active = tables.filter((table) => !table.archived);
  const mastered = active.filter((table) => table.created_by_id === user?.id);
  const playing = active.filter((table) => table.created_by_id !== user?.id);

  return (
    <div>
      <PageHeader
        eyebrow="campanhas"
        title="Minhas mesas"
        description="Sua próxima aventura começa aqui. Crie uma campanha como mestre ou entre na mesa de alguém com um código."
        actions={
          <>
            <JoinTableDialog
              initialCode={code || ""}
              trigger={
                <Button variant="outline" className="gap-2">
                  <Users className="h-4 w-4" /> Entrar com código
                </Button>
              }
            />
            <CreateTableDialog
              trigger={
                <Button className="gap-2">
                  <Plus className="h-4 w-4" /> Nova mesa
                </Button>
              }
            />
          </>
        }
      />

      {isLoading ? (
        <LoadingBlock label="Abrindo suas campanhas…" />
      ) : active.length === 0 ? (
        <EmptyState
          icon={Plus}
          title="Nenhuma mesa ainda"
          description="Crie sua primeira campanha escolhendo um dos oito gêneros — as regras já vêm prontas para jogar."
          action={
            <CreateTableDialog trigger={<Button className="mt-2 gap-2"><Plus className="h-4 w-4" /> Criar mesa</Button>} />
          }
        />
      ) : (
        <div className="space-y-9">
          {mastered.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-3">
                <h2 className="font-display text-xl text-foreground">Campanhas que você mestra</h2>
                <span className="h-px flex-1 bg-border" />
                <span className="font-mono text-[10px] text-muted-foreground">{mastered.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {mastered.map((table) => (
                  <TableCard key={table.id} table={table} to="/tables/$tableId" params={{ tableId: table.id }} />
                ))}
              </div>
            </section>
          )}

          {playing.length > 0 && (
            <section>
              <div className="mb-3 flex items-center gap-3">
                <h2 className="font-display text-xl text-foreground">Mesas em que você joga</h2>
                <span className="h-px flex-1 bg-border" />
                <span className="font-mono text-[10px] text-muted-foreground">{playing.length}</span>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {playing.map((table) => (
                  <TableCard key={table.id} table={table} to="/tables/$tableId" params={{ tableId: table.id }} />
                ))}
              </div>
            </section>
          )}

          <p className="text-center text-xs text-muted-foreground">
            Precisa de outra campanha?{" "}
            <Link to="/systems" className="text-primary hover:underline">
              veja os sistemas de regras disponíveis
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}