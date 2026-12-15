import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, UserCheck, UserX } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, useTable, useTableCharacters } from "@/hooks/useTableData";
import { LoadingBlock } from "@/components/common/Primitives";
import { CharacterCard } from "@/components/character/CharacterCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/characters")({
  component: TableCharactersPage,
});

function TableCharactersPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);

  const review = useMutation({
    mutationFn: ({ id, status }) => base44.entities.Character.update(id, { status }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      toast.success(variables.status === "approved" ? "Ficha aprovada." : "Ficha devolvida para ajustes.");
    },
  });

  if (isLoading || !table) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const visible = characters.filter((character) => !character.archived);
  const pending = visible.filter((character) => character.status === "pending");
  const approved = visible.filter((character) => character.status === "approved");
  const rest = visible.filter((character) => character.status !== "pending" && character.status !== "approved");

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">Fichas da campanha</h2>
          <p className="text-xs text-muted-foreground">
            {approved.length} aprovadas · {pending.length} aguardando · {rest.length} em rascunho
          </p>
        </div>
        <Link to="/characters/new" search={{ table: tableId }}>
          <Button className="gap-2">
            <Plus className="h-4 w-4" /> Criar personagem
          </Button>
        </Link>
      </div>

      {gm && pending.length > 0 && (
        <section>
          <p className="eyebrow mb-3">aguardando sua aprovação</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {pending.map((character) => (
              <div key={character.id} className="panel p-4">
                <CharacterCard character={character} rules={table.rules} />
                <div className="mt-3 flex gap-2">
                  <Button size="sm" className="flex-1 gap-1.5" onClick={() => review.mutate({ id: character.id, status: "approved" })}>
                    <UserCheck className="h-3.5 w-3.5" /> aprovar
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1.5"
                    onClick={() => review.mutate({ id: character.id, status: "draft" })}
                  >
                    <UserX className="h-3.5 w-3.5" /> devolver
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <p className="eyebrow mb-3">aprovadas</p>
        {approved.length === 0 ? (
          <div className="panel p-6 text-sm text-muted-foreground">Nenhuma ficha aprovada ainda.</div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {approved.map((character) => (
              <CharacterCard key={character.id} character={character} rules={table.rules} />
            ))}
          </div>
        )}
      </section>

      {rest.length > 0 && (
        <section>
          <p className="eyebrow mb-3">em construção</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {rest.map((character) => (
              <CharacterCard key={character.id} character={character} rules={table.rules} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}