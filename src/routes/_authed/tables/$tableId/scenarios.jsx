import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Map, Plus, Share2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, memberIdsOf, tableContent, useTable } from "@/hooks/useTableData";
import { useTableRules } from "@/hooks/useTableRules";
import { LoadingBlock } from "@/components/common/Primitives";
import { ContentDialog } from "@/components/table/ContentDialog";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/scenarios")({
  component: ScenariosPage,
});

function ScenariosPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { saveContent } = useTableRules(tableId, table);

  const setCurrent = useMutation({
    mutationFn: (scenario) =>
      base44.entities.GameTable.update(tableId, { current_scenario: scenario.name }).then(() =>
        base44.entities.JournalEntry.create({
          table_id: table.id,
          gm_id: table.created_by_id,
          member_ids: memberIdsOf(table),
          title: `Cenário atual: ${scenario.name}`,
          body: scenario.description,
          kind: "event",
          visibility: "players",
          author_name: table.gm_name || "Mestre",
        }),
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["table", tableId] });
      queryClient.invalidateQueries({ queryKey: ["journal", tableId] });
      toast.success("Cenário compartilhado com o grupo.");
    },
  });

  if (isLoading || !table) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const scenarios = tableContent(table, "scenarios");

  const upsert = (scenario) => {
    const exists = scenarios.some((item) => item.id === scenario.id);
    saveContent("scenarios", exists ? scenarios.map((item) => (item.id === scenario.id ? scenario : item)) : [...scenarios, scenario]);
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">Cenários</h2>
          <p className="text-xs text-muted-foreground">
            Cenário atual: <span className="text-foreground">{table.current_scenario || "não definido"}</span>
          </p>
        </div>
        {gm && (
          <ContentDialog
            type="scenario"
            onSave={upsert}
            trigger={
              <Button className="gap-2">
                <Plus className="h-4 w-4" /> Novo cenário
              </Button>
            }
          />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {scenarios.map((scenario) => (
          <div key={scenario.id} className="panel flex flex-col p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Map className="h-4 w-4 text-primary/80" />
                <p className="font-display text-lg leading-tight text-foreground">{scenario.name}</p>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground">perigo {scenario.danger}</span>
            </div>
            <p className="mt-2 flex-1 text-xs leading-relaxed text-muted-foreground">{scenario.description}</p>
            {gm && scenario.secret && (
              <p className="mt-2 rounded-lg border border-purple-500/30 bg-purple-500/5 p-2 text-[11px] text-purple-300">
                segredo: {scenario.secret}
              </p>
            )}
            <div className="mt-3 flex items-center justify-between border-t border-border/60 pt-2">
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{scenario.type}</span>
              {gm && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" className="h-6 gap-1 px-2 text-[10px]" onClick={() => setCurrent.mutate(scenario)}>
                    <Share2 className="h-3 w-3" /> tornar atual
                  </Button>
                  <ContentDialog
                    type="scenario"
                    initial={scenario}
                    onSave={upsert}
                    trigger={
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]">
                        editar
                      </Button>
                    }
                  />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}