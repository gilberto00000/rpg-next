import { useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { tableRules } from "@/hooks/useTableData";

const EMPTY = {
  classes: [],
  skills: [],
  abilities: [],
  conditions: [],
  items: [],
  enemies: [],
  scenarios: [],
};

/** Atualiza o conteúdo editável da mesa (regras + biblioteca). */
export function useTableRules(tableId, table) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (rules) => base44.entities.GameTable.update(tableId, { rules }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["table", tableId] }),
  });

  const saveContent = (type, items) => {
    const rules = tableRules(table);
    const content = { ...EMPTY, ...(rules.content || {}), [type]: items };
    mutation.mutate({ ...rules, content });
  };

  return { saveContent, saveRules: mutation.mutate, isSaving: mutation.isPending };
}