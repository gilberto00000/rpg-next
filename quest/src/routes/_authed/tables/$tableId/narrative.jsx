import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, tableRules, useTable, useTableCharacters } from "@/hooks/useTableData";
import { useAutomationRunner } from "@/hooks/useAutomationRunner";
import { Button } from "@/components/ui/button";
import { LoadingBlock } from "@/components/common/Primitives";
import NarrativeStates from "@/components/narrative/NarrativeStates";
import StateDialog from "@/components/narrative/StateDialog";
import AutomationCard from "@/components/automation/AutomationCard";
import AutomationDialog from "@/components/automation/AutomationDialog";

export const Route = createFileRoute("/_authed/tables/$tableId/narrative")({
  component: NarrativePage,
});

function NarrativePage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);
  const gm = isGm(table, user?.id);
  const fireAutomation = useAutomationRunner(table);

  const [stateOpen, setStateOpen] = useState(false);
  const [editingState, setEditingState] = useState(null);
  const [automationOpen, setAutomationOpen] = useState(false);
  const [editingAutomation, setEditingAutomation] = useState(null);
  const [focusId, setFocusId] = useState("");
  const [runningId, setRunningId] = useState(null);

  const { data: states = [] } = useQuery({
    queryKey: ["narrative", tableId],
    queryFn: () =>
      base44.entities.NarrativeState.filter(
        { table_id: tableId, archived: false },
        { sort: "created_date", limit: 100 },
      ),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId,
  });

  const { data: automations = [] } = useQuery({
    queryKey: ["automations", tableId],
    queryFn: () =>
      base44.entities.Automation.filter(
        { table_id: tableId, archived: false },
        { sort: "-priority", limit: 60 },
      ),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId && gm,
  });

  useEffect(() => {
    const unsubscribe = base44.entities.NarrativeState.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["narrative", tableId] });
    });
    return unsubscribe;
  }, [queryClient, tableId]);

  const refreshStates = () => queryClient.invalidateQueries({ queryKey: ["narrative", tableId] });
  const refreshAutomations = () => queryClient.invalidateQueries({ queryKey: ["automations", tableId] });

  if (isLoading || !table) return <LoadingBlock label="Abrindo a narrativa…" />;

  const resourceKey = tableRules(table)?.resources?.[0]?.key;
  const activeCharacters = characters.filter((character) => !character.archived);

  const openNewState = () => {
    setEditingState(null);
    setStateOpen(true);
  };

  const openState = (state) => {
    setEditingState(state);
    setStateOpen(true);
  };

  const openNewAutomation = () => {
    setEditingAutomation(null);
    setAutomationOpen(true);
  };

  const openAutomation = (automation) => {
    setEditingAutomation(automation);
    setAutomationOpen(true);
  };

  const runAutomation = async (automation) => {
    setRunningId(automation.id);
    await fireAutomation(automation.trigger, {
      characterId: focusId || undefined,
      only: automation,
    });
    setRunningId(null);
    refreshAutomations();
  };

  const toggleAutomation = async (automation) => {
    await base44.entities.Automation.update(automation.id, { enabled: automation.enabled === false });
    refreshAutomations();
  };

  const duplicateAutomation = async (automation) => {
    const copy = { ...automation };
    delete copy.id;
    delete copy.created_date;
    delete copy.updated_date;
    delete copy.created_by_id;
    await base44.entities.Automation.create({
      ...copy,
      name: `${automation.name} (cópia)`,
      run_count: 0,
      last_run_at: "",
      log: [],
    });
    refreshAutomations();
  };

  const removeAutomation = async (automation) => {
    await base44.entities.Automation.delete(automation.id);
    refreshAutomations();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">narrativa</p>
          <h2 className="mt-1 font-display text-2xl text-foreground">Relógios, estados e automações</h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Acompanhe ameaças em segmentos, registre o estado do mundo e faça a mesa reagir sozinha aos eventos da
            campanha.
          </p>
        </div>
        {gm && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-1.5" onClick={openNewState}>
              <Plus className="h-4 w-4" /> indicador
            </Button>
            <Button className="gap-1.5" onClick={openNewAutomation}>
              <Sparkles className="h-4 w-4" /> automação
            </Button>
          </div>
        )}
      </div>

      <section className="space-y-3">
        <h3 className="font-display text-lg text-foreground">Relógios e estados do mundo</h3>
        <NarrativeStates
          states={states}
          isGm={gm}
          onCreate={openNewState}
          onEdit={openState}
          onRefresh={refreshStates}
        />
      </section>

      {gm ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg text-foreground">Automações</h3>
            <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
              executar como
              <select
                className="arcane-field h-8 w-auto py-0 text-xs"
                value={focusId}
                onChange={(event) => setFocusId(event.target.value)}
              >
                <option value="">sem personagem</option>
                {activeCharacters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {automations.length === 0 ? (
            <div className="panel flex flex-col items-start gap-3 p-5">
              <p className="text-sm text-muted-foreground">
                Nenhuma automação ainda. Crie uma regra que reaja a combate, dano, cura ou execução manual.
              </p>
              <Button size="sm" className="gap-1.5" onClick={openNewAutomation}>
                <Sparkles className="h-3.5 w-3.5" /> criar automação
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              {automations.map((automation) => (
                <AutomationCard
                  key={automation.id}
                  automation={automation}
                  states={states}
                  running={runningId === automation.id}
                  onEdit={openAutomation}
                  onDuplicate={duplicateAutomation}
                  onDelete={removeAutomation}
                  onToggle={toggleAutomation}
                  onRun={runAutomation}
                />
              ))}
            </div>
          )}

          <p className="text-[11px] leading-relaxed text-muted-foreground">
            As automações rodam quando o evento escolhido acontece no combate ou na mesa virtual, no máximo uma vez por
            evento. Elas não disparam umas às outras, o que impede ciclos.
          </p>
        </section>
      ) : (
        <p className="text-xs text-muted-foreground">As automações são configuradas pelo mestre da campanha.</p>
      )}

      <StateDialog
        open={stateOpen}
        onOpenChange={setStateOpen}
        state={editingState}
        table={table}
        onSaved={refreshStates}
      />

      <AutomationDialog
        open={automationOpen}
        onOpenChange={setAutomationOpen}
        automation={editingAutomation}
        table={table}
        states={states}
        characters={activeCharacters}
        resourceKey={resourceKey}
        onSaved={refreshAutomations}
      />
    </div>
  );
}