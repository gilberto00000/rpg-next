import { createFileRoute } from "@tanstack/react-router";
import { Plus, Skull } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isGm, tableContent, useTable } from "@/hooks/useTableData";
import { useTableRules } from "@/hooks/useTableRules";
import { LoadingBlock } from "@/components/common/Primitives";
import { ContentDialog } from "@/components/table/ContentDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/bestiary")({
  component: BestiaryPage,
});

function BestiaryPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const { data: table, isLoading } = useTable(tableId);
  const { saveContent } = useTableRules(tableId, table);

  if (isLoading || !table) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const enemies = tableContent(table, "enemies");
  const rules = table.rules;

  const upsert = (enemy) => {
    const exists = enemies.some((item) => item.id === enemy.id);
    saveContent("enemies", exists ? enemies.map((item) => (item.id === enemy.id ? enemy : item)) : [...enemies, enemy]);
  };

  const remove = (id) => saveContent("enemies", enemies.filter((item) => item.id !== id));

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">NPCs e inimigos</h2>
          <p className="text-xs text-muted-foreground">Fichas simplificadas usadas nos combates e cenários.</p>
        </div>
        {gm && (
          <ContentDialog
            type="enemy"
            onSave={upsert}
            attributes={rules?.attributes}
            resources={rules?.resources}
            trigger={
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Novo inimigo
              </Button>
            }
          />
        )}
      </div>

      {enemies.length === 0 ? (
        <div className="panel p-8 text-center text-sm text-muted-foreground">
          Nenhum inimigo cadastrado. {gm ? "Crie o primeiro para usar nos combates." : "O mestre ainda não cadastrou nenhum."}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {enemies.map((enemy) => (
            <div key={enemy.id} className="panel p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Skull className="h-4 w-4 text-destructive/80" />
                  <p className="font-display text-lg leading-tight text-foreground">{enemy.name}</p>
                </div>
                <span className="font-mono text-[10px] text-muted-foreground">dif. {enemy.difficulty}</span>
              </div>
              <p className="mt-2 line-clamp-3 text-xs text-muted-foreground">{enemy.description}</p>
              <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                <span>
                  vida <span className="font-mono text-foreground">{enemy.hp}</span> · defesa{" "}
                  <span className="font-mono text-foreground">{enemy.defense}</span>
                </span>
                {gm && (
                  <div className="flex gap-1">
                    <ContentDialog
                      type="enemy"
                      initial={enemy}
                      onSave={upsert}
                      trigger={
                        <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]">
                          editar
                        </Button>
                      }
                    />
                    <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] hover:text-destructive" onClick={() => remove(enemy.id)}>
                      excluir
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}