import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, ChevronLeft, ChevronRight, Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useTableList, tableRules } from "@/hooks/useTableData";
import { deriveStats } from "@/lib/rulesEngine";
import { formatModifier } from "@/lib/rulesEngine";
import {
  assignArray,
  attributeBounds,
  attributesValid,
  buildCharacter,
  defaultAttributes,
  rollAttributeSet,
  spentPoints,
} from "@/lib/characterBuilder";
import { Button } from "@/components/ui/button";
import { Field, LoadingBlock } from "@/components/common/Primitives";

const STEPS = ["Identidade", "Classe", "Atributos", "Perícias", "Habilidades", "Equipamento", "História", "Revisão"];

export function CharacterWizard({ initialTableId }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: tables = [], isLoading } = useTableList();
  const [step, setStep] = useState(0);
  const [tableId, setTableId] = useState(initialTableId || "");
  const [method, setMethod] = useState("buy");
  const [form, setForm] = useState({
    name: "",
    image_url: "",
    class_id: "",
    class_name: "",
    attributes: {},
    skills: [],
    abilities: [],
    inventory: [],
    story: "",
    money: 10,
    submit: true,
  });

  const table = tables.find((item) => item.id === tableId);
  const rules = table ? tableRules(table) : null;
  const content = rules?.content;
  const attributes = form.attributes && Object.keys(form.attributes).length ? form.attributes : defaultAttributes(rules);
  const stats = useMemo(() => (rules ? deriveStats(rules, attributes, 1) : null), [rules, attributes]);

  const mutation = useMutation({
    mutationFn: (submit) =>
      base44.entities.Character.create(buildCharacter({ table, user, form: { ...form, submit }, rules })),
    onSuccess: (character, submit) => {
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      toast.success(submit ? "Ficha enviada ao mestre." : "Rascunho salvo.");
      navigate({ to: "/characters/$characterId", params: { characterId: character.id } });
    },
    onError: () => toast.error("Não foi possível salvar a ficha."),
  });

  if (isLoading) return <LoadingBlock />;

  if (!table) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Escolha a mesa em que este personagem vai jogar. As regras da mesa definem atributos, recursos e conteúdo
          disponível.
        </p>
        {tables.length === 0 ? (
          <div className="panel p-6 text-sm text-muted-foreground">
            Você ainda não participa de nenhuma mesa. Crie uma em “Minhas mesas” ou peça o código ao mestre.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {tables.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTableId(item.id);
                  setForm({ ...form, attributes: {}, skills: [], abilities: [], inventory: [] });
                }}
                className="panel p-4 text-left transition-colors hover:border-primary/50"
              >
                <p className="font-display text-lg text-foreground">{item.name}</p>
                <p className="text-xs text-muted-foreground">{item.system_name}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  const setAttributes = (next) => setForm((current) => ({ ...current, attributes: next }));

  const changeAttribute = (key, delta) => {
    const attribute = rules.attributes.find((item) => item.key === key);
    const bounds = attributeBounds(rules, attribute, method);
    const current = Number(attributes[key] ?? bounds.min);
    const next = Math.min(bounds.max, Math.max(bounds.min, current + delta));
    setAttributes({ ...attributes, [key]: next });
  };

  const toggleList = (field, entry, limit) => {
    const list = form[field];
    const exists = list.find((item) => item.id === entry.id);
    if (exists) {
      setForm({ ...form, [field]: list.filter((item) => item.id !== entry.id) });
      return;
    }
    if (limit && list.length >= limit) {
      toast.error(`Escolha no máximo ${limit}.`);
      return;
    }
    setForm({ ...form, [field]: [...list, entry] });
  };

  const error = attributesValid(rules, attributes, method);
  const remaining = (rules.points.total || 0) - spentPoints(rules, attributes);
  const chosenClass = content.classes.find((item) => item.id === form.class_id);

  const canAdvance = () => {
    if (step === 0) return form.name.trim().length > 1;
    if (step === 1) return !!form.class_id;
    if (step === 2) return !error;
    if (step === 3) return form.skills.length >= 2;
    if (step === 4) return form.abilities.length >= 1;
    return true;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5">
        {STEPS.map((label, index) => (
          <button
            key={label}
            type="button"
            onClick={() => index <= step && setStep(index)}
            className={`rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition-colors ${
              index === step
                ? "border-primary bg-primary/15 text-primary"
                : index < step
                  ? "border-border text-foreground/70"
                  : "border-border/50 text-muted-foreground/50"
            }`}
          >
            {index + 1}. {label}
          </button>
        ))}
      </div>

      <div className="panel p-5 sm:p-6">
        {step === 0 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-foreground">Quem é esse personagem?</h2>
            <Field label="Nome">
              <input
                className="arcane-field"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="Aldric, o Errante"
                maxLength={60}
              />
            </Field>
            <Field label="Retrato (link da imagem)" hint="Opcional. Cole o endereço de uma arte ou foto.">
              <input
                className="arcane-field"
                value={form.image_url}
                onChange={(event) => setForm({ ...form, image_url: event.target.value })}
                placeholder="https://…"
              />
            </Field>
            <p className="rounded-xl border border-border/70 bg-background/40 p-3 text-xs leading-relaxed text-muted-foreground">
              Mesa: <span className="text-foreground">{table.name}</span> · sistema{" "}
              <span className="text-foreground">{table.system_name}</span>. As regras desta mesa já estão aplicadas nas
              próximas etapas.
            </p>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-foreground">Classe ou arquétipo</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {content.classes.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setForm({ ...form, class_id: item.id, class_name: item.name })}
                  className={`rounded-xl border p-4 text-left transition-colors ${
                    form.class_id === item.id ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/40"
                  }`}
                >
                  <p className="font-display text-lg text-foreground">{item.name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{item.description}</p>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-primary/80">
                    recomendado: {item.recommended.join(" · ")}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 className="font-display text-2xl text-foreground">Distribuição de atributos</h2>
              <div className="flex gap-1.5">
                {[
                  ["buy", "Compra"],
                  ["free", "Livre"],
                  ["array", "Predefinido"],
                  ["roll", "Rolagem"],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setMethod(key);
                      if (key === "array") setAttributes(assignArray(rules));
                      if (key === "roll") setAttributes(rollAttributeSet(rules));
                    }}
                    className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                      method === key ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-muted-foreground">
              {method === "buy" && `Você tem ${rules.points.total} pontos. Cada ponto até ${rules.points.min + 5} custa 1; acima disso, 2.`}
              {method === "free" && `Distribua livremente entre ${rules.points.min} e ${rules.points.max} por atributo.`}
              {method === "array" && "Valores predefinidos do sistema, distribuídos automaticamente — ajuste se quiser."}
              {method === "roll" && "Valores rolados (4d6, descarta o menor). Role novamente se não gostar do resultado."}
            </p>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rules.attributes.map((attribute) => (
                <div key={attribute.key} className="rounded-xl border border-border/70 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{attribute.label}</span>
                    <span className="font-mono text-[10px] text-primary">
                      {formatModifier(stats?.context?.[`${attribute.key}_MOD`] ?? 0)}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => changeAttribute(attribute.key, -1)}>
                      −
                    </Button>
                    <span className="flex-1 text-center font-display text-2xl text-foreground">{attributes[attribute.key]}</span>
                    <Button type="button" size="icon" variant="outline" className="h-7 w-7" onClick={() => changeAttribute(attribute.key, 1)}>
                      +
                    </Button>
                  </div>
                  <p className="mt-1 text-center font-mono text-[10px] text-muted-foreground">
                    {attribute.min}–{attribute.max}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid gap-2 rounded-xl border border-border/70 bg-background/40 p-3 text-xs sm:grid-cols-3">
              <p>
                Pontos disponíveis: <span className="font-mono text-foreground">{rules.points.total}</span>
              </p>
              <p>
                Utilizados: <span className="font-mono text-foreground">{spentPoints(rules, attributes)}</span>
              </p>
              <p>
                Restantes:{" "}
                <span className={`font-mono ${remaining < 0 ? "text-destructive" : "text-foreground"}`}>{remaining}</span>
              </p>
            </div>

            <div className="rounded-xl border border-border/70 p-3">
              <p className="eyebrow">recursos derivados</p>
              <div className="mt-2 flex flex-wrap gap-4 text-sm">
                {Object.entries(stats?.resources || {}).map(([key, value]) => (
                  <span key={key} className="text-muted-foreground">
                    {rules.resources.find((resource) => resource.key === key)?.label}:{" "}
                    <span className="font-mono text-foreground">{value.max}</span>
                  </span>
                ))}
                <span className="text-muted-foreground">
                  Defesa: <span className="font-mono text-foreground">{stats?.defense}</span>
                </span>
              </div>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-2xl text-foreground">Perícias</h2>
              <p className="mt-1 text-xs text-muted-foreground">Escolha de 2 a 4 perícias treinadas ({form.skills.length} selecionadas).</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {content.skills.map((skill) => {
                const active = form.skills.some((item) => item.id === skill.id);
                return (
                  <button
                    key={skill.id}
                    type="button"
                    onClick={() => toggleList("skills", { ...skill, training: 1 }, 4)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground">{skill.name}</span>
                      <span className="font-mono text-[10px] text-primary">{skill.attribute}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{skill.description}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-2xl text-foreground">Habilidades</h2>
              <p className="mt-1 text-xs text-muted-foreground">Escolha até 3 habilidades iniciais ({form.abilities.length} selecionadas).</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {content.abilities.map((ability) => {
                const active = form.abilities.some((item) => item.id === ability.id);
                return (
                  <button
                    key={ability.id}
                    type="button"
                    onClick={() => toggleList("abilities", ability, 3)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground">{ability.name}</span>
                      <span className="font-mono text-[10px] uppercase text-muted-foreground">{ability.type}</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{ability.description}</p>
                    <p className="mt-1 font-mono text-[10px] text-primary/80">
                      {ability.cost > 0 ? `${ability.cost} ${ability.resource || ""}` : "sem custo"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="font-display text-2xl text-foreground">Equipamento inicial</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Escolha até 4 itens. Itens equipados somam seus modificadores à ficha.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {content.items.map((item) => {
                const active = form.inventory.some((entry) => entry.id === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleList("inventory", { ...item, quantity: 1, equipped: false }, 4)}
                    className={`rounded-xl border p-3 text-left transition-colors ${
                      active ? "border-primary/60 bg-primary/10" : "border-border hover:border-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-foreground">{item.name}</span>
                      <span className="font-mono text-[10px] uppercase text-muted-foreground">{item.category}</span>
                    </div>
                    <p className="mt-1 font-mono text-[10px] text-primary/80">
                      {item.damage ? `dano ${item.damage}` : Object.keys(item.mods || {}).length ? "bônus" : "—"} · peso {item.weight}
                    </p>
                  </button>
                );
              })}
            </div>
            <Field label="Dinheiro inicial">
              <input
                type="number"
                min={0}
                className="arcane-field w-32"
                value={form.money}
                onChange={(event) => setForm({ ...form, money: Number(event.target.value) })}
              />
            </Field>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-foreground">História do personagem</h2>
            <p className="text-xs text-muted-foreground">
              Conte de onde ele vem e o que busca. O mestre usa isso para amarrar a campanha ao seu personagem.
            </p>
            <textarea
              className="arcane-field min-h-[180px] resize-y"
              value={form.story}
              onChange={(event) => setForm({ ...form, story: event.target.value })}
              placeholder="Sobrevivente de Valdheim, carrega a espada do pai e uma dívida que não sabe pagar…"
              maxLength={2000}
            />
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h2 className="font-display text-2xl text-foreground">Revisão</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-border/70 p-4">
                <p className="eyebrow">identidade</p>
                <p className="mt-2 font-display text-xl text-foreground">{form.name || "Sem nome"}</p>
                <p className="text-xs text-muted-foreground">
                  {chosenClass?.name || "Sem classe"} · {table.name}
                </p>
              </div>
              <div className="rounded-xl border border-border/70 p-4">
                <p className="eyebrow">recursos</p>
                <div className="mt-2 space-y-1 text-sm">
                  {Object.entries(stats?.resources || {}).map(([key, value]) => (
                    <p key={key} className="flex justify-between text-muted-foreground">
                      <span>{rules.resources.find((resource) => resource.key === key)?.label}</span>
                      <span className="font-mono text-foreground">{value.max}</span>
                    </p>
                  ))}
                  <p className="flex justify-between text-muted-foreground">
                    <span>Defesa</span>
                    <span className="font-mono text-foreground">{stats?.defense}</span>
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-border/70 p-4 text-sm">
              <p className="eyebrow">atributos</p>
              <div className="mt-2 flex flex-wrap gap-3">
                {rules.attributes.map((attribute) => (
                  <span key={attribute.key} className="text-muted-foreground">
                    {attribute.label}{" "}
                    <span className="font-mono text-foreground">
                      {attributes[attribute.key]} ({formatModifier(stats?.context?.[`${attribute.key}_MOD`] ?? 0)})
                    </span>
                  </span>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                {form.skills.length} perícias
              </span>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                {form.abilities.length} habilidades
              </span>
              <span className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">
                {form.inventory.length} itens
              </span>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3">
        <Button variant="ghost" onClick={() => setStep(Math.max(0, step - 1))} disabled={step === 0} className="gap-1.5">
          <ChevronLeft className="h-4 w-4" /> Voltar
        </Button>
        {step < STEPS.length - 1 ? (
          <Button onClick={() => setStep(step + 1)} disabled={!canAdvance()} className="gap-1.5">
            Continuar <ChevronRight className="h-4 w-4" />
          </Button>
        ) : (
          <div className="flex gap-2">
            <Button variant="outline" disabled={mutation.isPending || !!error} onClick={() => mutation.mutate(false)}>
              Salvar rascunho
            </Button>
            <Button disabled={mutation.isPending || !!error} onClick={() => mutation.mutate(true)} className="gap-2">
              {mutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Enviar ao mestre
            </Button>
          </div>
        )}
      </div>

      <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <Sparkles className="h-3.5 w-3.5 text-primary/70" />
        Novo no RPG? Cada etapa explica o que está sendo decidido — você pode voltar e ajustar quando quiser.
      </p>
    </div>
  );
}