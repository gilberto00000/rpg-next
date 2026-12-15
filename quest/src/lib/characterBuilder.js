import { evaluateFormula, deriveStats, computeModifiers } from "@/lib/rulesEngine";

export function defaultAttributes(rules) {
  const attributes = {};
  (rules?.attributes || []).forEach((attribute) => {
    attributes[attribute.key] = attribute.default ?? attribute.min ?? 0;
  });
  return attributes;
}

/** Piso da compra de pontos (o mínimo do atributo é apenas o limite absoluto). */
export function buyFloor(rules) {
  return Number(rules?.points?.min ?? 8);
}

const BUY_COST = (value, floor) => {
  const step = value - floor;
  if (step <= 0) return 0;
  if (step <= 5) return step;
  return 5 + (step - 5) * 2;
};

export function spentPoints(rules, attributes) {
  const floor = buyFloor(rules);
  return (rules?.attributes || []).reduce(
    (total, attribute) => total + BUY_COST(Number(attributes[attribute.key] ?? floor), floor),
    0,
  );
}

export function attributeCost(rules, key, attributes) {
  const attribute = (rules?.attributes || []).find((item) => item.key === key);
  if (!attribute) return 0;
  return BUY_COST(Number(attributes[key] ?? buyFloor(rules)), buyFloor(rules));
}

/** Limites aplicáveis ao método de distribuição escolhido. */
export function attributeBounds(rules, attribute, method) {
  if (method === "free") return { min: attribute.min, max: attribute.max };
  return {
    min: Math.max(attribute.min, buyFloor(rules)),
    max: Math.min(attribute.max, Number(rules?.points?.max ?? attribute.max)),
  };
}

export function attributesValid(rules, attributes, method) {
  const list = rules?.attributes || [];
  for (const attribute of list) {
    const value = Number(attributes[attribute.key]);
    if (!Number.isFinite(value)) return `Defina um valor para ${attribute.label}.`;
    const bounds = attributeBounds(rules, attribute, method);
    if (value < bounds.min) return `${attribute.label} não pode ser menor que ${bounds.min}.`;
    if (value > bounds.max) return `${attribute.label} não pode passar de ${bounds.max}.`;
  }
  if (method === "buy") {
    const spent = spentPoints(rules, attributes);
    if (spent > (rules?.points?.total ?? 0)) return "Você gastou mais pontos do que o disponível.";
  }
  return null;
}

export function rollAttributeSet(rules) {
  const values = [];
  (rules?.attributes || []).forEach(() => {
    const dice = [1, 2, 3, 4].map(() => Math.floor(Math.random() * 6) + 1);
    dice.sort((a, b) => b - a);
    const sum = dice[0] + dice[1] + dice[2];
    const attribute = rules.attributes[values.length];
    values.push(Math.min(attribute.max, Math.max(attribute.min, sum)));
  });
  const attributes = {};
  (rules?.attributes || []).forEach((attribute, index) => {
    attributes[attribute.key] = values[index];
  });
  return attributes;
}

export function assignArray(rules) {
  const array = rules?.points?.array || [];
  const attributes = {};
  (rules?.attributes || []).forEach((attribute, index) => {
    attributes[attribute.key] = array[index] ?? attribute.default;
  });
  return attributes;
}

export function buildCharacter({ table, user, form, rules }) {
  const stats = deriveStats(rules, form.attributes, 1);
  return {
    table_id: table.id,
    table_name: table.name,
    system_key: table.genre,
    gm_id: table.created_by_id,
    owner_name: user?.full_name || user?.email || "Jogador",
    name: form.name,
    image_url: form.image_url || "",
    class_id: form.class_id || "",
    class_name: form.class_name || "",
    level: 1,
    xp: 0,
    story: form.story || "",
    attributes: form.attributes,
    resources: stats.resources,
    skills: form.skills || [],
    abilities: form.abilities || [],
    inventory: form.inventory || [],
    conditions: [],
    defense: stats.defense,
    money: form.money ?? 10,
    notes: "",
    status: form.submit ? "pending" : "draft",
    archived: false,
  };
}

/** Recalcula recursos e defesa preservando os valores atuais quando possível. */
export function recalculate(character, rules) {
  const stats = deriveStats(rules, character.attributes || {}, character.level || 1);
  const resources = {};
  Object.entries(stats.resources).forEach(([key, value]) => {
    const current = character.resources?.[key]?.current;
    resources[key] = {
      max: value.max,
      current: typeof current === "number" ? Math.min(current, value.max) : value.max,
    };
  });
  return { ...character, resources, defense: stats.defense };
}

export function modifierPreview(rules, attributes) {
  return computeModifiers(rules, attributes);
}

export function derivedPreview(rules, attributes) {
  const stats = deriveStats(rules, attributes, 1);
  return stats;
}

export function skillTestBonus(skill, context) {
  const attributeValue = Number(context?.[skill.attribute] ?? 0);
  const mod = context?.[`${skill.attribute}_MOD`];
  return (typeof mod === "number" ? mod : attributeValue) + (skill.bonus || 0) + (skill.training || 0) * 2;
}

export function previewFormula(formula, context) {
  return evaluateFormula(formula, context, 0);
}