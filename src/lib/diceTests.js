import { base44 } from "@/api/base44Client";
import { buildContext, rollDice, rollPool } from "@/lib/rulesEngine";
import { memberIdsOf } from "@/hooks/useTableData";

/** Executa um teste respeitando o modo de resolução do sistema. */
export function performTest({ rules, attributes, level = 1, skill, attributeKey, bonus = 0, difficulty }) {
  const context = buildContext(rules, attributes, level);
  const mode = rules?.dice?.mode || "target";
  const key = skill?.attribute || attributeKey;
  const attributeValue = Number(context[key] ?? 0);
  const mod = typeof context[`${key}_MOD`] === "number" ? context[`${key}_MOD`] : attributeValue;

  if (mode === "pool") {
    const count = Math.max(1, Math.round(attributeValue + (skill?.training || 0) + bonus));
    const threshold = rules?.dice?.difficulty || 6;
    const pool = rollPool(count, 10, threshold);
    return {
      formula: `${count}d10`,
      rolls: pool.rolls,
      successes: pool.successes,
      total: pool.total,
      difficulty: threshold,
      outcome: pool.successes > 0 ? "sucesso" : "falha",
      mode,
    };
  }

  const formula = rules?.dice?.test || "1d20";
  const roll = rollDice(formula);
  const total = roll.total + mod + bonus + (skill?.bonus || 0);
  const target = Number(difficulty ?? rules?.dice?.difficulty ?? 10);
  const outcome = mode === "percentile" ? (roll.total <= target ? "sucesso" : "falha") : total >= target ? "sucesso" : "falha";
  return { formula, rolls: roll.rolls, modifier: mod + bonus, total, difficulty: target, outcome, mode };
}

/** Registra a rolagem no histórico da mesa. */
export async function logRoll({ table, character, user, result, label, visibility = "public" }) {
  if (!table) return null;
  return base44.entities.DiceRoll.create({
    table_id: table.id,
    table_name: table.name,
    gm_id: table.created_by_id,
    member_ids: memberIdsOf(table),
    roller_name: user?.full_name || user?.email || "Jogador",
    character_name: character?.name || "",
    mode: result.mode || "normal",
    formula: result.formula,
    label: label || "",
    results: result.rolls || [],
    modifier: result.modifier || 0,
    total: result.total || 0,
    successes: result.successes ?? 0,
    difficulty: result.difficulty ?? 0,
    outcome: result.outcome || "",
    visibility,
    system_key: table.genre,
  });
}

/** Bônus somados pelos itens equipados. */
export function equipmentBonuses(character) {
  const equipped = (character?.inventory || []).filter((item) => item.equipped);
  return equipped.reduce(
    (acc, item) => {
      const mods = item.mods || {};
      acc.defense += Number(mods.defense || mods.defesa || 0);
      acc.tests += Number(mods.testes || 0);
      return acc;
    },
    { defense: 0, tests: 0 },
  );
}