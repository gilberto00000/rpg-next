import { useCallback, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { runTableAutomations } from "@/lib/server-fns";

/**
 * Dispara as automações da mesa. A execução acontece no servidor, que valida o
 * vínculo do usuário com a mesa e grava todas as alterações de uma vez.
 */
export function useAutomationRunner(table) {
  const queryClient = useQueryClient();
  const busyRef = useRef(false);
  const tableId = table?.id;

  const fire = useCallback(
    async (trigger, options = {}) => {
      if (!tableId || busyRef.current) return [];
      busyRef.current = true;
      try {
        const result = await runTableAutomations({
          data: {
            tableId,
            trigger,
            characterId: options.characterId || undefined,
            amount: Number(options.amount) || 0,
            onlyId: options.only?.id,
          },
        });

        const applied = result?.applied || [];
        if (applied.length === 0) return [];

        toast.success(`Automação: ${applied.map((item) => item.name).join(", ")}`, {
          description: applied
            .flatMap((item) => item.labels)
            .slice(0, 4)
            .join(" · "),
        });

        queryClient.invalidateQueries({ queryKey: ["characters"] });
        queryClient.invalidateQueries({ queryKey: ["journal", tableId] });
        queryClient.invalidateQueries({ queryKey: ["narrative", tableId] });
        queryClient.invalidateQueries({ queryKey: ["automations", tableId] });

        return applied;
      } catch (error) {
        toast.error("Não foi possível executar a automação.");
        return [];
      } finally {
        busyRef.current = false;
      }
    },
    [tableId, queryClient],
  );

  return fire;
}