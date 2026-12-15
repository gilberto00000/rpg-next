import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

/**
 * Mantém o mapa ativo em estado local (resposta imediata ao arrastar e desenhar)
 * e grava no servidor com debounce, para que os outros participantes recebam
 * a mudança pela assinatura em tempo real.
 *
 * `apply` aceita um objeto de alteração ou uma função que recebe o estado mais
 * recente — assim duas alterações próximas não sobrescrevem uma à outra.
 */
export function useBattleMapDoc(map, options = {}) {
  const readOnly = !!options.readOnly;
  const queryClient = useQueryClient();
  const [doc, setDoc] = useState(map || null);
  const docRef = useRef(map || null);
  const patchRef = useRef({});
  const timerRef = useRef(null);

  useEffect(() => {
    if (!map) {
      docRef.current = null;
      setDoc(null);
      return;
    }
    if (timerRef.current || Object.keys(patchRef.current).length > 0) return;
    if (docRef.current?.id === map.id && docRef.current?.updated_date === map.updated_date) return;
    docRef.current = map;
    setDoc(map);
  }, [map]);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const flush = useCallback(async () => {
    const payload = patchRef.current;
    const target = docRef.current;
    patchRef.current = {};
    timerRef.current = null;
    if (!target?.id || Object.keys(payload).length === 0) return;
    try {
      const saved = await base44.entities.BattleMap.update(target.id, payload);
      if (saved?.updated_date && docRef.current?.id === target.id) {
        docRef.current = { ...docRef.current, updated_date: saved.updated_date };
        setDoc(docRef.current);
      }
    } catch (error) {
      // A verdade do servidor volta pela invalidação abaixo.
    } finally {
      queryClient.invalidateQueries({ queryKey: ["maps", target.table_id] });
    }
  }, [queryClient]);

  const apply = useCallback(
    (patchOrFunction) => {
      const previous = docRef.current;
      if (!previous?.id) return;
      const patch =
        typeof patchOrFunction === "function" ? patchOrFunction(previous) : patchOrFunction;
      if (!patch) return;
      const next = { ...previous, ...patch };
      docRef.current = next;
      setDoc(next);
      if (readOnly) return;
      patchRef.current = { ...patchRef.current, ...patch };
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        flush();
      }, 450);
    },
    [flush, readOnly],
  );

  return { doc, apply };
}