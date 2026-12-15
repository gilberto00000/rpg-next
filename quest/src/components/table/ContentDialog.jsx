import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/common/Primitives";

const slug = (value) =>
  String(value)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const FIELDS = {
  class: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["recommended", "Atributos recomendados (separados por vírgula)"],
  ],
  skill: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["attribute", "Atributo associado"],
  ],
  ability: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["type", "Tipo (ativo ou passivo)"],
    ["cost", "Custo", "number"],
    ["resource", "Recurso consumido"],
    ["effect", "Fórmula de efeito (ex.: 2d6 + FOR_MOD)"],
    ["duration", "Duração"],
  ],
  condition: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["duration", "Duração em turnos", "number"],
  ],
  item: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["category", "Categoria"],
    ["damage", "Dano (ex.: 1d8)"],
    ["weight", "Peso", "number"],
  ],
  enemy: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["hp", "Vida", "number"],
    ["defense", "Defesa", "number"],
    ["difficulty", "Dificuldade", "number"],
  ],
  scenario: [
    ["name", "Nome"],
    ["description", "Descrição", "textarea"],
    ["type", "Tipo"],
    ["danger", "Nível de perigo", "number"],
    ["secret", "Anotações secretas do mestre", "textarea"],
  ],
};

function defaultsFor(type, item) {
  return {
    id: item?.id || "",
    name: item?.name || "",
    description: item?.description || "",
    recommended: (item?.recommended || []).join(", "),
    attribute: item?.attribute || "",
    type: item?.type || (type === "ability" ? "ativo" : "ruína"),
    cost: item?.cost ?? 1,
    resource: item?.resource || "",
    effect: item?.effect || "1d6",
    duration: item?.duration ?? 3,
    category: item?.category || "diverso",
    damage: item?.damage || "",
    weight: item?.weight ?? 1,
    hp: item?.hp ?? 10,
    defense: item?.defense ?? 10,
    difficulty: item?.difficulty ?? 1,
    danger: item?.danger ?? 2,
    secret: item?.secret || "",
  };
}

function buildItem(type, values, existing) {
  const base = {
    id: existing?.id || slug(values.name),
    name: values.name.trim(),
    description: values.description.trim(),
  };
  if (type === "class") {
    return {
      ...base,
      recommended: values.recommended.split(",").map((entry) => entry.trim()).filter(Boolean),
      bonus: existing?.bonus || {},
      ability_names: existing?.ability_names || [],
      skill_names: existing?.skill_names || [],
      item_names: existing?.item_names || [],
      prerequisites: existing?.prerequisites || [],
      progression: existing?.progression || "Ganha uma habilidade nova a cada 2 níveis.",
    };
  }
  if (type === "skill") {
    return { ...base, attribute: values.attribute, training: existing?.training || 0, bonus: existing?.bonus || 0 };
  }
  if (type === "ability") {
    return {
      ...base,
      type: values.type === "passivo" ? "passivo" : "ativo",
      cost: Number(values.cost) || 0,
      resource: values.resource || null,
      effect: values.effect || "0",
      duration: values.duration || "instantâneo",
      level: existing?.level || 1,
      mods: existing?.mods || {},
      conditions: existing?.conditions || [],
    };
  }
  if (type === "condition") {
    return {
      ...base,
      duration: Number(values.duration) || 1,
      modifiers: existing?.modifiers || {},
      periodic: existing?.periodic || null,
      removal: existing?.removal || "Teste de resistência ou descanso",
    };
  }
  if (type === "item") {
    return {
      ...base,
      category: values.category || "diverso",
      damage: values.damage || null,
      heal: existing?.heal || null,
      mods: existing?.mods || {},
      weight: Number(values.weight) || 0,
      quantity: existing?.quantity || 1,
      equipped: existing?.equipped || false,
    };
  }
  if (type === "enemy") {
    return {
      ...base,
      hp: Number(values.hp) || 10,
      defense: Number(values.defense) || 10,
      difficulty: Number(values.difficulty) || 1,
      attributes: existing?.attributes || {},
      abilities: existing?.abilities || [],
      rewards: { xp: 20 + Number(values.difficulty || 1) * 15 },
    };
  }
  return {
    ...base,
    type: values.type || "ruína",
    danger: Number(values.danger) || 1,
    public_info: values.description.trim(),
    secret: values.secret || "",
    points_of_interest: existing?.points_of_interest || [],
  };
}

export function ContentDialog({ type, initial, onSave, trigger, attributes = [], resources = [] }) {
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(() => defaultsFor(type, initial));

  useEffect(() => {
    if (open) setValues(defaultsFor(type, initial));
  }, [open, type, initial]);

  const fields = FIELDS[type] || FIELDS.item;

  const optionsFor = (key) => {
    if (key === "attribute") return attributes.map((attribute) => attribute.key);
    if (key === "resource") return resources.map((resource) => resource.key);
    if (type === "item" && key === "category") return ["arma", "armadura", "acessório", "consumível", "ferramenta", "diverso"];
    if (type === "ability" && key === "type") return ["ativo", "passivo"];
    return null;
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {initial ? "Editar" : "Novo"} {type === "enemy" ? "NPC ou inimigo" : type}
          </DialogTitle>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!values.name.trim()) {
              toast.error("Informe um nome.");
              return;
            }
            onSave(buildItem(type, values, initial));
            setOpen(false);
          }}
        >
          {fields.map(([key, label, kind]) => {
            const options = optionsFor(key);
            return (
              <Field key={key} label={label}>
                {options ? (
                  <select
                    className="arcane-field"
                    value={values[key] ?? ""}
                    onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  >
                    <option value="">Selecione…</option>
                    {options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : kind === "textarea" ? (
                  <textarea
                    className="arcane-field min-h-[80px]"
                    value={values[key] ?? ""}
                    onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  />
                ) : (
                  <input
                    className="arcane-field"
                    type={kind === "number" ? "number" : "text"}
                    value={values[key] ?? ""}
                    onChange={(event) => setValues({ ...values, [key]: event.target.value })}
                  />
                )}
              </Field>
            );
          })}
          <Button type="submit" className="w-full">
            Salvar
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}