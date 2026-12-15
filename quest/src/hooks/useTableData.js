import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { systemByKey } from "@/lib/systemSeed";

export function useTable(tableId) {
  return useQuery({
    queryKey: ["table", tableId],
    queryFn: () => base44.entities.GameTable.get(tableId),
    enabled: !!tableId,
  });
}

export function useTableList() {
  return useQuery({
    queryKey: ["tables"],
    queryFn: () => base44.entities.GameTable.list({ sort: "-updated_date", limit: 60 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
  });
}

export function useMyCharacters() {
  return useQuery({
    queryKey: ["characters", "mine"],
    queryFn: () => base44.entities.Character.list({ sort: "-updated_date", limit: 100 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
  });
}

export function useTableCharacters(tableId) {
  return useQuery({
    queryKey: ["characters", "table", tableId],
    queryFn: () => base44.entities.Character.filter({ table_id: tableId }, { sort: "-created_date", limit: 100 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId,
  });
}

export function useActiveCombat(tableId) {
  return useQuery({
    queryKey: ["combat", tableId],
    queryFn: () => base44.entities.Combat.filter({ table_id: tableId, active: true }, { sort: "-created_date", limit: 5 }),
    select: (data) => {
      const items = Array.isArray(data) ? data : data?.items || [];
      return items[0] ?? null;
    },
    enabled: !!tableId,
  });
}

export function useTableMaps(tableId, enabled = true) {
  return useQuery({
    queryKey: ["maps", tableId],
    queryFn: () => base44.entities.BattleMap.filter({ table_id: tableId }, { sort: "created_date", limit: 60 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId && enabled,
  });
}

export function useSessions(tableId) {
  return useQuery({
    queryKey: ["sessions", tableId],
    queryFn: () => base44.entities.GameSession.filter({ table_id: tableId }, { sort: "-created_date", limit: 60 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId,
  });
}

export function useJournal(tableId) {
  return useQuery({
    queryKey: ["journal", tableId],
    queryFn: () => base44.entities.JournalEntry.filter({ table_id: tableId }, { sort: "-created_date", limit: 80 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId,
  });
}

export function useRolls(tableId) {
  return useQuery({
    queryKey: ["rolls", tableId],
    queryFn: () => base44.entities.DiceRoll.filter({ table_id: tableId }, { sort: "-created_date", limit: 60 }),
    select: (data) => (Array.isArray(data) ? data : data?.items || []),
    enabled: !!tableId,
  });
}

/** Regras efetivas da mesa (com fallback para o modelo global do gênero). */
export function tableRules(table) {
  if (table?.rules?.attributes?.length) return table.rules;
  return systemByKey(table?.genre).rules;
}

export function tableContent(table, type) {
  return tableRules(table)?.content?.[type] || [];
}

export function isGm(table, userId) {
  return !!table && !!userId && table.created_by_id === userId;
}

export function memberIdsOf(table) {
  if (!table) return [];
  return Array.from(new Set([table.created_by_id, ...(table.members || [])].filter(Boolean)));
}