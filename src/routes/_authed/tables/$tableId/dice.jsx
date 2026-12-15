import { useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useRolls, useTable } from "@/hooks/useTableData";
import { logRoll } from "@/lib/diceTests";
import { LoadingBlock } from "@/components/common/Primitives";
import { DicePad } from "@/components/dice/DicePad";
import { RollHistory } from "@/components/dice/RollHistory";

export const Route = createFileRoute("/_authed/tables/$tableId/dice")({
  component: DicePage,
});

function DicePage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: rolls = [] } = useRolls(tableId);

  useEffect(() => {
    const unsubscribe = base44.entities.DiceRoll.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["rolls", tableId] });
    });
    return unsubscribe;
  }, [queryClient, tableId]);

  if (isLoading || !table) return <LoadingBlock />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
      <section className="panel p-5">
        <h2 className="mb-4 font-display text-xl text-foreground">Mesa de dados</h2>
        <DicePad
          onRoll={async (result, options) => {
            await logRoll({
              table,
              character: null,
              user,
              result,
              label: options.label,
              visibility: options.visibility,
            });
            queryClient.invalidateQueries({ queryKey: ["rolls", tableId] });
            toast.success(`Rolagem registrada: ${result.total}`);
          }}
        />
        <p className="mt-4 text-[11px] leading-relaxed text-muted-foreground">
          Rolagens públicas aparecem para todo o grupo em tempo real. As privadas ficam só com você; as do mestre,
          apenas com ele.
        </p>
      </section>

      <section>
        <h2 className="mb-4 font-display text-xl text-foreground">Histórico da mesa</h2>
        <RollHistory rolls={rolls} />
      </section>
    </div>
  );
}