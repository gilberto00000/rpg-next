import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isGm, tableRules, useTable } from "@/hooks/useTableData";
import { useTableRules } from "@/hooks/useTableRules";
import { validateFormula } from "@/lib/rulesEngine";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/rules")({
  component: RulesPage,
});

function RulesPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const { data: table, isLoading } = useTable(tableId);
  const { saveRules, isSaving } = useTableRules(tableId, table);
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (table && !draft) setDraft(JSON.parse(JSON.stringify(tableRules(table))));
  }, [table, draft]);

  if (isLoading || !table || !draft) return <LoadingBlock />;

  const gm = isGm(table, user?.id);
  const update = (patch) => setDraft({ ...draft, ...patch });

  const save = () => {
    const errors = [
      validateFormula(draft.formulas?.defense) && "fórmula de defesa",
      ...(draft.resources || []).map((resource) => validateFormula(resource.max) && `máximo de ${resource.label}`),
    ].filter(Boolean);
    if (errors.length) {
      toast.error(`Revise a ${errors[0]}.`);
      return;
    }
    saveRules(draft);
    toast.success("Regras da mesa atualizadas.");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl text-foreground">Motor de regras da mesa</h2>
          <p className="text-xs text-muted-foreground">
            {gm
              ? "As alterações valem só para esta campanha — o modelo global permanece intacto."
              : "Somente o mestre pode alterar as regras. Esta é a configuração atual da campanha."}
          </p>
        </div>
        {gm && (
          <Button className="gap-2" onClick={save} disabled={isSaving}>
            <Save className="h-4 w-4" /> Salvar regras
          </Button>
        )}
      </div>

      <section className="panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <p className="eyebrow">atributos</p>
          {gm && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() =>
                update({
                  attributes: [
                    ...(draft.attributes || []),
                    { key: `ATR${(draft.attributes || []).length + 1}`, label: "Novo atributo", min: 1, max: 10, default: 3 },
                  ],
                })
              }
            >
              <Plus className="h-3.5 w-3.5" /> adicionar
            </Button>
          )}
        </div>
        <div className="space-y-2">
          {(draft.attributes || []).map((attribute, index) => (
            <div key={index} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-5">
              <label className="text-[11px] text-muted-foreground">
                chave
                <input
                  className="arcane-field mt-1 font-mono text-xs"
                  value={attribute.key}
                  disabled={!gm}
                  onChange={(event) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...attribute, key: event.target.value.toUpperCase() };
                    update({ attributes });
                  }}
                />
              </label>
              <label className="text-[11px] text-muted-foreground">
                nome
                <input
                  className="arcane-field mt-1 text-xs"
                  value={attribute.label}
                  disabled={!gm}
                  onChange={(event) => {
                    const attributes = [...draft.attributes];
                    attributes[index] = { ...attribute, label: event.target.value };
                    update({ attributes });
                  }}
                />
              </label>
              {[
                ["min", "mín."],
                ["max", "máx."],
                ["default", "inicial"],
              ].map(([field, label]) => (
                <label key={field} className="text-[11px] text-muted-foreground">
                  {label}
                  <input
                    type="number"
                    className="arcane-field mt-1 text-xs"
                    value={attribute[field]}
                    disabled={!gm}
                    onChange={(event) => {
                      const attributes = [...draft.attributes];
                      attributes[index] = { ...attribute, [field]: Number(event.target.value) };
                      update({ attributes });
                    }}
                  />
                </label>
              ))}
              {gm && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="text-muted-foreground hover:text-destructive"
                  onClick={() => update({ attributes: draft.attributes.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="panel p-5">
        <p className="eyebrow mb-3">recursos e fórmulas</p>
        <div className="space-y-3">
          {(draft.resources || []).map((resource, index) => (
            <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_2fr_auto]">
              <label className="text-[11px] text-muted-foreground">
                recurso
                <input
                  className="arcane-field mt-1 text-xs"
                  value={resource.label}
                  disabled={!gm}
                  onChange={(event) => {
                    const resources = [...draft.resources];
                    resources[index] = { ...resource, label: event.target.value };
                    update({ resources });
                  }}
                />
              </label>
              <label className="text-[11px] text-muted-foreground">
                fórmula do máximo
                <input
                  className="arcane-field mt-1 font-mono text-xs"
                  value={resource.max}
                  disabled={!gm}
                  onChange={(event) => {
                    const resources = [...draft.resources];
                    resources[index] = { ...resource, max: event.target.value };
                    update({ resources });
                  }}
                />
              </label>
              {gm && (
                <Button
                  size="icon"
                  variant="ghost"
                  className="mt-4 text-muted-foreground hover:text-destructive"
                  onClick={() => update({ resources: draft.resources.filter((_, i) => i !== index) })}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              )}
            </div>
          ))}
          {gm && (
            <Button
              size="sm"
              variant="outline"
              className="gap-1.5"
              onClick={() =>
                update({
                  resources: [...(draft.resources || []), { key: `recurso${(draft.resources || []).length + 1}`, label: "Novo recurso", max: "10" }],
                })
              }
            >
              <Plus className="h-3.5 w-3.5" /> novo recurso
            </Button>
          )}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {[
            ["defense", "Defesa"],
            ["initiative", "Iniciativa"],
          ].map(([key, label]) => (
            <label key={key} className="text-[11px] text-muted-foreground">
              {label}
              <input
                className="arcane-field mt-1 font-mono text-xs"
                value={draft.formulas?.[key] || ""}
                disabled={!gm}
                onChange={(event) => update({ formulas: { ...draft.formulas, [key]: event.target.value } })}
              />
            </label>
          ))}
          <label className="text-[11px] text-muted-foreground">
            dados do teste
            <input
              className="arcane-field mt-1 font-mono text-xs"
              value={draft.dice?.test || ""}
              disabled={!gm}
              onChange={(event) => update({ dice: { ...draft.dice, test: event.target.value } })}
            />
          </label>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Variáveis disponíveis: chaves dos atributos, <span className="font-mono">FOR_MOD</span>,{" "}
          <span className="font-mono">nivel</span>. Funções: floor, ceil, round, abs, min, max, if.
        </p>
      </section>

      <section className="panel p-5">
        <p className="eyebrow mb-3">dificuldades e progressão</p>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-[11px] text-muted-foreground">
            dificuldade padrão
            <input
              type="number"
              className="arcane-field mt-1 text-xs"
              value={draft.dice?.difficulty ?? 10}
              disabled={!gm}
              onChange={(event) => update({ dice: { ...draft.dice, difficulty: Number(event.target.value) } })}
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            pontos iniciais
            <input
              type="number"
              className="arcane-field mt-1 text-xs"
              value={draft.points?.total ?? 0}
              disabled={!gm}
              onChange={(event) => update({ points: { ...draft.points, total: Number(event.target.value) } })}
            />
          </label>
          <label className="text-[11px] text-muted-foreground">
            XP por nível
            <input
              type="number"
              className="arcane-field mt-1 text-xs"
              value={draft.progression?.xpPerLevel ?? 100}
              disabled={!gm}
              onChange={(event) => update({ progression: { ...draft.progression, xpPerLevel: Number(event.target.value) } })}
            />
          </label>
        </div>
        <label className="mt-3 block text-[11px] text-muted-foreground">
          observações de progressão
          <textarea
            className="arcane-field mt-1 min-h-[70px] text-xs"
            value={draft.progression?.note || ""}
            disabled={!gm}
            onChange={(event) => update({ progression: { ...draft.progression, note: event.target.value } })}
          />
        </label>
      </section>

      <section className="panel p-5">
        <p className="eyebrow mb-3">conteúdo da mesa</p>
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {Object.entries(draft.content || {}).map(([key, items]) => (
            <div key={key} className="rounded-xl border border-border/70 px-3 py-2">
              <p className="text-[11px] capitalize text-muted-foreground">{key}</p>
              <p className="font-display text-xl text-foreground">{items.length}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}