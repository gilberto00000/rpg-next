export const TRIGGERS = [
  { value: "combat_start", label: "Ao iniciar combate" },
  { value: "combat_end", label: "Ao encerrar combate" },
  { value: "round_start", label: "Ao iniciar rodada" },
  { value: "turn_end", label: "Ao finalizar turno" },
  { value: "damage_taken", label: "Ao receber dano" },
  { value: "heal_received", label: "Ao recuperar vida" },
  { value: "manual", label: "Execução manual" },
];

export const CONDITION_TYPES = [
  { value: "resource_below_pct", label: "Recurso abaixo de (%)", needs: "value" },
  { value: "resource_above_pct", label: "Recurso acima de (%)", needs: "value" },
  { value: "has_condition", label: "Possui a condição", needs: "text" },
  { value: "class_is", label: "Classe é", needs: "text" },
  { value: "level_min", label: "Nível mínimo", needs: "value" },
  { value: "clock_at_least", label: "Relógio com pelo menos", needs: "state" },
  { value: "flag_is", label: "Estado do mundo é", needs: "state" },
];

export const ACTION_TYPES = [
  { value: "resource_delta", label: "Alterar recurso (valor)", needs: "value" },
  { value: "resource_set_pct", label: "Definir recurso (%)", needs: "value" },
  { value: "apply_condition", label: "Aplicar condição", needs: "text" },
  { value: "remove_condition", label: "Remover condição", needs: "text" },
  { value: "grant_xp", label: "Conceder experiência", needs: "value" },
  { value: "grant_item", label: "Conceder item", needs: "text" },
  { value: "advance_clock", label: "Avançar relógio", needs: "state" },
  { value: "set_flag", label: "Definir estado do mundo", needs: "state" },
  { value: "message", label: "Exibir mensagem", needs: "text" },
];

export const MAX_ACTIONS = 10;
export const MAX_AUTOMATIONS_PER_EVENT = 10;

export function makeId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

export function primaryPool(character, resourceKey) {
  const pool = character?.resources?.[resourceKey];
  if (!pool) return { current: 0, max: 0, pct: 0 };
  const max = Number(pool.max) || 0;
  const current = Number(pool.current) || 0;
  return { current, max, pct: max > 0 ? (current / max) * 100 : 0 };
}

export function buildContext({ character, states = [], resourceKey, amount = 0, trigger }) {
  return {
    character: character || null,
    states,
    resourceKey,
    amount: Number(amount) || 0,
    trigger,
    pool: primaryPool(character, resourceKey),
  };
}

export function evaluateCondition(condition, ctx) {
  const value = Number(condition.value) || 0;
  const text = (condition.text || "").trim().toLowerCase();
  const state = ctx.states.find((item) => item.id === condition.state_id);
  let result = false;

  switch (condition.type) {
    case "resource_below_pct":
      result = ctx.pool.max > 0 && ctx.pool.pct < value;
      break;
    case "resource_above_pct":
      result = ctx.pool.max > 0 && ctx.pool.pct > value;
      break;
    case "has_condition":
      result = (ctx.character?.conditions || []).some(
        (item) => (item.name || "").trim().toLowerCase() === text,
      );
      break;
    case "class_is":
      result = (ctx.character?.class_name || "").trim().toLowerCase() === text;
      break;
    case "level_min":
      result = (Number(ctx.character?.level) || 1) >= value;
      break;
    case "clock_at_least":
      result = !!state && (Number(state.progress) || 0) >= value;
      break;
    case "flag_is":
      result = !!state && String(state.value || "").trim().toLowerCase() === String(condition.value || "").trim().toLowerCase();
      break;
    default:
      result = false;
  }

  return condition.negate ? !result : result;
}

export function conditionsPass(automation, ctx) {
  const conditions = automation.conditions || [];
  if (conditions.length === 0) return true;
  const results = conditions.map((condition) => evaluateCondition(condition, ctx));
  return automation.match_mode === "any" ? results.some(Boolean) : results.every(Boolean);
}

export function conditionResults(automation, ctx) {
  return (automation.conditions || []).map((condition) => ({
    condition,
    passed: evaluateCondition(condition, ctx),
  }));
}

export function planActions(automation) {
  return (automation.actions || []).slice(0, MAX_ACTIONS);
}

export function describeCondition(condition, states = []) {
  const state = states.find((item) => item.id === condition.state_id);
  const base = CONDITION_TYPES.find((item) => item.value === condition.type)?.label || condition.type;
  let detail = "";
  if (condition.type === "has_condition" || condition.type === "class_is") detail = condition.text || "—";
  else if (condition.type === "clock_at_least" || condition.type === "flag_is")
    detail = `${state?.name || "relógio"} ${condition.value ? `= ${condition.value}` : ""}`.trim();
  else detail = `${condition.value ?? 0}`;
  return `${condition.negate ? "NÃO " : ""}${base}: ${detail}`;
}

export function describeAction(action, states = []) {
  const state = states.find((item) => item.id === action.state_id);
  const base = ACTION_TYPES.find((item) => item.value === action.type)?.label || action.type;
  let detail = "";
  if (action.type === "apply_condition" || action.type === "remove_condition" || action.type === "grant_item")
    detail = action.text || "—";
  else if (action.type === "message") detail = action.text || "—";
  else if (action.type === "advance_clock" || action.type === "set_flag")
    detail = `${state?.name || "estado"}${action.value ? ` → ${action.value}` : ""}`;
  else detail = `${action.value ?? 0}`;
  return `${base}: ${detail}`;
}

/**
 * Aplica um efeito sobre as cópias de trabalho (personagem e estados) e devolve
 * um rótulo curto para o histórico. Não grava nada — quem persiste é o executor.
 */
export function applyEffect(effect, draft, resourceKey) {
  const character = draft.character;
  const state = draft.states.find((item) => item.id === effect.state_id);

  switch (effect.type) {
    case "resource_delta":
    case "resource_set_pct": {
      if (!character || !resourceKey) return null;
      const pool = character.resources?.[resourceKey] || { current: 0, max: 10 };
      const max = Number(pool.max) || 0;
      const next =
        effect.type === "resource_delta"
          ? (Number(pool.current) || 0) + (Number(effect.value) || 0)
          : Math.round((max * (Number(effect.value) || 0)) / 100);
      const clamped = Math.max(0, Math.min(max || 9999, next));
      character.resources = { ...(character.resources || {}), [resourceKey]: { ...pool, current: clamped } };
      draft.characterChanged = true;
      return `${character.name}: ${resourceKey} ${clamped}/${max}`;
    }
    case "apply_condition": {
      if (!character || !effect.text) return null;
      const list = character.conditions || [];
      if (list.some((item) => (item.name || "").toLowerCase() === effect.text.toLowerCase())) return null;
      character.conditions = [
        ...list,
        { id: makeId("cond"), name: effect.text, remaining: Number(effect.value) || 1 },
      ];
      draft.characterChanged = true;
      return `${effect.text} aplicada em ${character.name}`;
    }
    case "remove_condition": {
      if (!character || !effect.text) return null;
      const list = character.conditions || [];
      const next = list.filter((item) => (item.name || "").toLowerCase() !== effect.text.toLowerCase());
      if (next.length === list.length) return null;
      character.conditions = next;
      draft.characterChanged = true;
      return `${effect.text} removida`;
    }
    case "grant_xp": {
      if (!character) return null;
      character.xp = (Number(character.xp) || 0) + (Number(effect.value) || 0);
      draft.characterChanged = true;
      return `+${Number(effect.value) || 0} XP para ${character.name}`;
    }
    case "grant_item": {
      if (!character || !effect.text) return null;
      character.inventory = [
        ...(character.inventory || []),
        { id: makeId("item"), name: effect.text, qty: 1 },
      ];
      draft.characterChanged = true;
      return `${effect.text} concedido`;
    }
    case "advance_clock": {
      if (!state || state.kind !== "clock") return null;
      const segments = Number(state.segments) || 6;
      const next = Math.max(0, Math.min(segments, (Number(state.progress) || 0) + (Number(effect.value) || 1)));
      if (next === Number(state.progress || 0)) return null;
      state.progress = next;
      state.history = [...(state.history || []), { at: new Date().toISOString(), text: `Avançou para ${next}/${segments}` }].slice(-20);
      draft.changedStates.add(state.id);
      return `${state.name} ${next}/${segments}`;
    }
    case "set_flag": {
      if (!state || state.kind !== "flag") return null;
      const value = String(effect.text ?? effect.value ?? "").trim();
      if (String(state.value || "") === value) return null;
      state.value = value;
      state.history = [...(state.history || []), { at: new Date().toISOString(), text: `Definido como ${value}` }].slice(-20);
      draft.changedStates.add(state.id);
      return `${state.name} = ${value}`;
    }
    case "message": {
      if (!effect.text) return null;
      draft.messages.push(effect.text);
      return effect.text;
    }
    default:
      return null;
  }
}