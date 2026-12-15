import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, FlaskConical, Plus, Trash2, X } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { memberIdsOf } from "@/hooks/useTableData";
import {
  ACTION_TYPES,
  CONDITION_TYPES,
  MAX_ACTIONS,
  TRIGGERS,
  buildContext,
  conditionResults,
  conditionsPass,
  describeAction,
  makeId,
  planActions,
} from "@/lib/automationEngine";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/common/Primitives";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const BLANK = {
  id: "",
  name: "",
  description: "",
  category: "narrative",
  trigger: "manual",
  match_mode: "all",
  conditions: [],
  actions: [],
  enabled: true,
  priority: 0,
  run_limit: 0,
  cooldown_minutes: 0,
};

function conditionNeeds(type) {
  return CONDITION_TYPES.find((item) => item.value === type)?.needs;
}

function actionNeeds(type) {
  return ACTION_TYPES.find((item) => item.value === type)?.needs;
}

export default function AutomationDialog({
  open,
  onOpenChange,
  automation,
  table,
  states,
  characters,
  resourceKey,
  onSaved,
}) {
  const [form, setForm] = useState(BLANK);
  const [simCharacterId, setSimCharacterId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      automation
        ? {
            id: automation.id,
            name: automation.name || "",
            description: automation.description || "",
            category: automation.category || "narrative",
            trigger: automation.trigger || "manual",
            match_mode: automation.match_mode || "all",
            conditions: automation.conditions || [],
            actions: automation.actions || [],
            enabled: automation.enabled !== false,
            priority: automation.priority || 0,
            run_limit: automation.run_limit || 0,
            cooldown_minutes: automation.cooldown_minutes || 0,
          }
        : BLANK,
    );
    setSimCharacterId("");
  }, [open, automation]);

  const patch = (values) => setForm((current) => ({ ...current, ...values }));

  const updateRow = (key, id, values) =>
    patch({ [key]: form[key].map((row) => (row.id === id ? { ...row, ...values } : row)) });

  const addCondition = () =>
    patch({
      conditions: [...form.conditions, { id: makeId("cond"), type: "resource_below_pct", value: 30, text: "", state_id: "", negate: false }],
    });

  const addAction = () => {
    if (form.actions.length >= MAX_ACTIONS) {
      toast.error(`Limite de ${MAX_ACTIONS} ações por automação.`);
      return;
    }
    patch({
      actions: [...form.actions, { id: makeId("act"), type: "message", value: 1, text: "", state_id: "" }],
    });
  };

  const simulation = useMemo(() => {
    if (!open) return null;
    const character = characters.find((item) => item.id === simCharacterId) || null;
    const context = buildContext({
      character,
      states,
      resourceKey,
      amount: 0,
      trigger: form.trigger,
    });
    return {
      results: conditionResults(form, context),
      pass: conditionsPass(form, context),
      effects: planActions(form).map((action) => describeAction(action, states)),
      character,
    };
  }, [open, form, simCharacterId, characters, states, resourceKey]);

  const save = async () => {
    if (!form.name.trim()) {
      toast.error("Dê um nome à automação.");
      return;
    }
    if (form.actions.length === 0) {
      toast.error("Adicione ao menos uma ação.");
      return;
    }
    setSaving(true);
    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      category: form.category,
      trigger: form.trigger,
      match_mode: form.match_mode,
      conditions: form.conditions,
      actions: form.actions.slice(0, MAX_ACTIONS),
      enabled: form.enabled,
      priority: Number(form.priority) || 0,
      run_limit: Number(form.run_limit) || 0,
      cooldown_minutes: Number(form.cooldown_minutes) || 0,
    };
    try {
      if (form.id) {
        await base44.entities.Automation.update(form.id, payload);
      } else {
        await base44.entities.Automation.create({
          ...payload,
          run_count: 0,
          log: [],
          table_id: table.id,
          gm_id: table.created_by_id,
          member_ids: memberIdsOf(table),
          archived: false,
        });
      }
      toast.success(form.id ? "Automação atualizada." : "Automação criada.");
      onSaved?.();
      onOpenChange(false);
    } catch (error) {
      toast.error("Não foi possível salvar a automação.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {form.id ? "Editar automação" : "Nova automação"}
          </DialogTitle>
          <DialogDescription>
            Escolha o gatilho, as condições e as ações. Nada é executado enquanto você não salvar.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            <Field label="Nome">
              <input
                className="arcane-field"
                value={form.name}
                onChange={(event) => patch({ name: event.target.value })}
                placeholder="Sangramento ao ficar ferido"
              />
            </Field>
            <Field label="Gatilho">
              <select
                className="arcane-field"
                value={form.trigger}
                onChange={(event) => patch({ trigger: event.target.value })}
              >
                {TRIGGERS.map((trigger) => (
                  <option key={trigger.value} value={trigger.value}>
                    {trigger.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Descrição">
            <input
              className="arcane-field"
              value={form.description}
              onChange={(event) => patch({ description: event.target.value })}
              placeholder="O que esta automação representa na mesa."
            />
          </Field>

          <div className="grid gap-2 sm:grid-cols-4">
            <Field label="Prioridade">
              <input
                type="number"
                className="arcane-field"
                value={form.priority}
                onChange={(event) => patch({ priority: event.target.value })}
              />
            </Field>
            <Field label="Limite de execuções" hint="0 = ilimitado">
              <input
                type="number"
                min="0"
                className="arcane-field"
                value={form.run_limit}
                onChange={(event) => patch({ run_limit: event.target.value })}
              />
            </Field>
            <Field label="Recarga (min)" hint="0 = sem espera">
              <input
                type="number"
                min="0"
                className="arcane-field"
                value={form.cooldown_minutes}
                onChange={(event) => patch({ cooldown_minutes: event.target.value })}
              />
            </Field>
            <Field label="Condições">
              <select
                className="arcane-field"
                value={form.match_mode}
                onChange={(event) => patch({ match_mode: event.target.value })}
              >
                <option value="all">Todas (E)</option>
                <option value="any">Qualquer uma (OU)</option>
              </select>
            </Field>
          </div>

          <div className="space-y-2 rounded-xl border border-border/70 p-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">condições</p>
              <Button size="sm" variant="outline" className="h-6 gap-1 px-2 text-[10px]" onClick={addCondition}>
                <Plus className="h-3 w-3" /> adicionar
              </Button>
            </div>
            {form.conditions.length === 0 && (
              <p className="text-[11px] text-muted-foreground">Sem condições: a automação sempre executa.</p>
            )}
            {form.conditions.map((condition) => {
              const needs = conditionNeeds(condition.type);
              return (
                <div key={condition.id} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/30 p-2">
                  <select
                    className="arcane-field h-7 w-auto py-0 text-[11px]"
                    value={condition.type}
                    onChange={(event) => updateRow("conditions", condition.id, { type: event.target.value })}
                  >
                    {CONDITION_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>

                  {(needs === "value" || condition.type === "clock_at_least") && (
                    <input
                      type="number"
                      className="arcane-field h-7 w-16 py-0 text-[11px]"
                      value={condition.value ?? ""}
                      onChange={(event) => updateRow("conditions", condition.id, { value: event.target.value })}
                    />
                  )}

                  {needs === "state" && (
                    <select
                      className="arcane-field h-7 w-auto py-0 text-[11px]"
                      value={condition.state_id || ""}
                      onChange={(event) => updateRow("conditions", condition.id, { state_id: event.target.value })}
                    >
                      <option value="">indicador…</option>
                      {states.map((state) => (
                        <option key={state.id} value={state.id}>
                          {state.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {condition.type === "flag_is" && (
                    <input
                      className="arcane-field h-7 w-24 py-0 text-[11px]"
                      value={condition.value ?? ""}
                      onChange={(event) => updateRow("conditions", condition.id, { value: event.target.value })}
                      placeholder="valor"
                    />
                  )}

                  {needs === "text" && (
                    <input
                      className="arcane-field h-7 w-32 py-0 text-[11px]"
                      value={condition.text || ""}
                      onChange={(event) => updateRow("conditions", condition.id, { text: event.target.value })}
                      placeholder="texto"
                    />
                  )}

                  <label className="flex items-center gap-1 text-[10px] text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={!!condition.negate}
                      onChange={(event) => updateRow("conditions", condition.id, { negate: event.target.checked })}
                    />
                    NÃO
                  </label>

                  <Button
                    size="icon"
                    variant="ghost"
                    className="ml-auto h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() =>
                      patch({ conditions: form.conditions.filter((row) => row.id !== condition.id) })
                    }
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 rounded-xl border border-border/70 p-3">
            <div className="flex items-center justify-between">
              <p className="eyebrow">ações</p>
              <Button size="sm" variant="outline" className="h-6 gap-1 px-2 text-[10px]" onClick={addAction}>
                <Plus className="h-3 w-3" /> adicionar
              </Button>
            </div>
            {form.actions.length === 0 && (
              <p className="text-[11px] text-muted-foreground">Adicione ao menos uma ação.</p>
            )}
            {form.actions.map((action) => {
              const needs = actionNeeds(action.type);
              return (
                <div key={action.id} className="flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/30 p-2">
                  <select
                    className="arcane-field h-7 w-auto py-0 text-[11px]"
                    value={action.type}
                    onChange={(event) => updateRow("actions", action.id, { type: event.target.value })}
                  >
                    {ACTION_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>

                  {(needs === "value" || action.type === "advance_clock") && (
                    <input
                      type="number"
                      className="arcane-field h-7 w-16 py-0 text-[11px]"
                      value={action.value ?? ""}
                      onChange={(event) => updateRow("actions", action.id, { value: event.target.value })}
                    />
                  )}

                  {needs === "state" && (
                    <select
                      className="arcane-field h-7 w-auto py-0 text-[11px]"
                      value={action.state_id || ""}
                      onChange={(event) => updateRow("actions", action.id, { state_id: event.target.value })}
                    >
                      <option value="">indicador…</option>
                      {states.map((state) => (
                        <option key={state.id} value={state.id}>
                          {state.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {(needs === "text" || action.type === "set_flag") && (
                    <input
                      className="arcane-field h-7 flex-1 py-0 text-[11px]"
                      value={action.text || ""}
                      onChange={(event) => updateRow("actions", action.id, { text: event.target.value })}
                      placeholder={
                        action.type === "message"
                          ? "Mensagem exibida na mesa"
                          : action.type === "set_flag"
                            ? "novo valor"
                            : "texto"
                      }
                    />
                  )}

                  <Button
                    size="icon"
                    variant="ghost"
                    className="ml-auto h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => patch({ actions: form.actions.filter((row) => row.id !== action.id) })}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow flex items-center gap-1.5">
                <FlaskConical className="h-3 w-3" /> simulação
              </p>
              <select
                className="arcane-field h-7 w-auto py-0 text-[11px]"
                value={simCharacterId}
                onChange={(event) => setSimCharacterId(event.target.value)}
              >
                <option value="">sem personagem</option>
                {characters.map((character) => (
                  <option key={character.id} value={character.id}>
                    {character.name}
                  </option>
                ))}
              </select>
            </div>

            {simulation && (
              <div className="space-y-1.5 text-[11px]">
                <p className={simulation.pass ? "text-emerald-500" : "text-destructive"}>
                  {simulation.pass
                    ? "As condições permitem executar."
                    : "As condições bloqueiam a execução."}
                </p>
                {simulation.results.map((row) => (
                  <p key={row.condition.id} className="flex items-center gap-1.5 text-muted-foreground">
                    {row.passed ? (
                      <Check className="h-3 w-3 text-emerald-500" />
                    ) : (
                      <X className="h-3 w-3 text-destructive" />
                    )}
                    {row.condition.type}
                  </p>
                ))}
                <div className="border-t border-border/60 pt-1.5">
                  <p className="text-muted-foreground">Efeitos previstos:</p>
                  {simulation.effects.length === 0 && <p className="text-muted-foreground/70">nenhum</p>}
                  {simulation.effects.map((effect, index) => (
                    <p key={index} className="text-foreground">
                      · {effect}
                    </p>
                  ))}
                </div>
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">
              A simulação não altera dados — serve para conferir condições e efeitos.
            </p>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              cancelar
            </Button>
            <Button onClick={save} disabled={saving}>
              {saving ? "salvando…" : "salvar automação"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}