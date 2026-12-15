/**
 * Motor de regras compartilhado por todos os gêneros.
 * Fórmulas são interpretadas por um parser próprio — nunca `eval` nem `Function`.
 *
 * Gramática: + - * / % | comparações | parênteses | números | NdM (dados)
 *            | variáveis do contexto (atributos, modificadores, nível)
 *            | funções: floor, ceil, round, abs, min, max, if
 */

const FUNCTIONS = {
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  abs: Math.abs,
  min: Math.min,
  max: Math.max,
};

function tokenize(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    const rest = source.slice(i);
    const dice = /^(\d{0,3})d(\d{1,4})/i.exec(rest);
    if (dice) {
      tokens.push({ type: "dice", count: dice[1] ? Number(dice[1]) : 1, sides: Number(dice[2]) });
      i += dice[0].length;
      continue;
    }
    if (/[0-9]/.test(ch)) {
      let j = i;
      while (j < source.length && /[0-9.]/.test(source[j])) j += 1;
      tokens.push({ type: "number", value: Number(source.slice(i, j)) });
      i = j;
      continue;
    }
    if (/[A-Za-zÀ-ÿ_]/.test(ch)) {
      let j = i;
      while (j < source.length && /[A-Za-zÀ-ÿ0-9_]/.test(source[j])) j += 1;
      tokens.push({ type: "ident", value: source.slice(i, j) });
      i = j;
      continue;
    }
    const two = source.slice(i, i + 2);
    if (["<=", ">=", "==", "!=", "&&", "||"].includes(two)) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }
    if ("+-*/%<>".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i += 1;
      continue;
    }
    throw new Error(`Caractere não suportado na fórmula: ${ch}`);
  }
  return tokens;
}

function rollOne(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

function parse(tokens, context) {
  let index = 0;

  const peek = () => tokens[index];
  const next = () => tokens[index++];
  const isOp = (value) => {
    const token = peek();
    return token && token.type === "op" && token.value === value;
  };

  function comparison() {
    let left = additive();
    while (peek() && peek().type === "op" && ["<", "<=", ">", ">=", "==", "!=", "&&", "||"].includes(peek().value)) {
      const op = next().value;
      const right = additive();
      let result;
      if (op === "<") result = left < right;
      else if (op === "<=") result = left <= right;
      else if (op === ">") result = left > right;
      else if (op === ">=") result = left >= right;
      else if (op === "==") result = left === right;
      else if (op === "!=") result = left !== right;
      else if (op === "&&") result = Boolean(left) && Boolean(right);
      else result = Boolean(left) || Boolean(right);
      left = result ? 1 : 0;
    }
    return left;
  }

  function additive() {
    let value = multiplicative();
    while (isOp("+") || isOp("-")) {
      const op = next().value;
      const right = multiplicative();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }

  function multiplicative() {
    let value = unary();
    while (isOp("*") || isOp("/") || isOp("%")) {
      const op = next().value;
      const right = unary();
      if (op === "*") value *= right;
      else if (op === "/") value = right === 0 ? 0 : value / right;
      else value = right === 0 ? 0 : value % right;
    }
    return value;
  }

  function unary() {
    if (isOp("-")) {
      next();
      return -unary();
    }
    if (isOp("+")) {
      next();
      return unary();
    }
    return primary();
  }

  function primary() {
    const token = peek();
    if (!token) throw new Error("Fórmula incompleta");
    if (token.type === "number") {
      next();
      return token.value;
    }
    if (token.type === "dice") {
      next();
      let sum = 0;
      for (let i = 0; i < Math.min(token.count, 100); i += 1) sum += rollOne(token.sides);
      return sum;
    }
    if (token.type === "ident") {
      next();
      if (peek() && peek().type === "lparen") {
        next();
        const args = [];
        if (peek() && peek().type !== "rparen") {
          args.push(comparison());
          while (peek() && peek().type === "comma") {
            next();
            args.push(comparison());
          }
        }
        if (peek() && peek().type === "rparen") next();
        const name = token.value.toLowerCase();
        if (name === "if") return args[0] ? args[1] ?? 0 : args[2] ?? 0;
        const fn = FUNCTIONS[name];
        return fn ? fn(...args) : 0;
      }
      const key = token.value.toUpperCase();
      const value = context[key];
      return typeof value === "number" && Number.isFinite(value) ? value : 0;
    }
    if (token.type === "lparen") {
      next();
      const value = comparison();
      if (peek() && peek().type === "rparen") next();
      return value;
    }
    throw new Error("Expressão inválida");
  }

  const result = comparison();
  return result;
}

/** Avalia uma fórmula numérica de forma segura. */
export function evaluateFormula(formula, context = {}, fallback = 0) {
  if (formula === null || formula === undefined || formula === "") return fallback;
  if (typeof formula === "number") return formula;
  const normalized = {};
  Object.entries(context || {}).forEach(([key, value]) => {
    normalized[String(key).toUpperCase()] = value;
  });
  try {
    const tokens = tokenize(String(formula));
    const value = parse(tokens, normalized);
    return Number.isFinite(value) ? value : fallback;
  } catch (error) {
    return fallback;
  }
}

/** Valida uma fórmula devolvendo o erro em texto (ou null). */
export function validateFormula(formula) {
  if (!formula) return null;
  try {
    parse(tokenize(String(formula)), {});
    return null;
  } catch (error) {
    return error.message;
  }
}

/** Rola notação NdM + modificador. */
export function rollDice(formula, options = {}) {
  const { advantage = false, disadvantage = false } = options;
  const match = /^\s*(\d{0,3})d(\d{1,4})\s*([+-]\s*\d+)?\s*$/i.exec(String(formula));
  if (!match) return null;
  const count = match[1] ? Number(match[1]) : 1;
  const sides = Number(match[2]);
  const modifier = match[3] ? Number(match[3].replace(/\s/g, "")) : 0;
  const sets = advantage || disadvantage ? 2 : 1;
  const rolls = [];
  for (let set = 0; set < sets; set += 1) {
    const current = [];
    for (let i = 0; i < Math.min(count, 50); i += 1) current.push(rollOne(sides));
    rolls.push(current);
  }
  const chosen = sets === 1 ? rolls[0] : advantage
    ? rolls.reduce((a, b) => (b.reduce((x, y) => x + y, 0) > a.reduce((x, y) => x + y, 0) ? b : a))
    : rolls.reduce((a, b) => (b.reduce((x, y) => x + y, 0) < a.reduce((x, y) => x + y, 0) ? b : a));
  const sum = chosen.reduce((a, b) => a + b, 0);
  return { formula: `${count}d${sides}${modifier ? (modifier > 0 ? `+${modifier}` : modifier) : ""}`, rolls: chosen, allRolls: rolls, modifier, total: sum + modifier };
}

/** Rolagem de conjunto com contagem de sucessos (ex.: 5d10, sucesso em 6+). */
export function rollPool(count, sides, threshold) {
  const rolls = [];
  for (let i = 0; i < Math.min(count, 50); i += 1) rolls.push(rollOne(sides));
  const successes = rolls.filter((value) => value >= threshold).length;
  return { rolls, successes, total: rolls.reduce((a, b) => a + b, 0) };
}

/** Modificadores derivados a partir da fórmula do sistema. */
export function computeModifiers(rules, attributes = {}) {
  const template = rules?.modTemplate || "{key}";
  const mods = {};
  (rules?.attributes || []).forEach((attribute) => {
    const value = Number(attributes[attribute.key] ?? attribute.default ?? 0);
    const formula = String(template).replace(/\{key\}/g, attribute.key);
    mods[`${attribute.key}_MOD`] = evaluateFormula(formula, { ...attributes, [attribute.key]: value }, 0);
  });
  return mods;
}

/** Contexto completo usado pelas fórmulas (atributos + modificadores + nível). */
export function buildContext(rules, attributes = {}, level = 1) {
  return { ...attributes, ...computeModifiers(rules, attributes), nivel: level, level };
}

/** Recursos derivados (máximo) e defesa. */
export function deriveStats(rules, attributes = {}, level = 1) {
  const context = buildContext(rules, attributes, level);
  const resources = {};
  (rules?.resources || []).forEach((resource) => {
    const max = Math.max(0, Math.round(evaluateFormula(resource.max, context, 10)));
    resources[resource.key] = { max, current: max };
  });
  const defense = Math.round(evaluateFormula(rules?.formulas?.defense, context, 10));
  return { context, resources, defense };
}

/** Executa um teste do sistema e devolve o resultado narrado. */
export function runTest({ rules, attributes, level = 1, skillBonus = 0, difficulty, diceFormula, modifier = 0 }) {
  const context = buildContext(rules, attributes, level);
  const formula = diceFormula || rules?.dice?.test || "1d20";
  const roll = rollDice(formula);
  if (!roll) return null;
  const total = roll.total + skillBonus + modifier;
  const target = Number(difficulty ?? rules?.dice?.difficulty ?? 10);
  const mode = rules?.dice?.mode || "target";
  let outcome;
  if (mode === "percentile") {
    outcome = roll.total <= target ? "sucesso" : "falha";
  } else if (mode === "pool") {
    const pool = rollPool(Number(context[Object.keys(context)[0]]) || 1, 10, target);
    return { formula, rolls: pool.rolls, total: pool.total, successes: pool.successes, difficulty: target, outcome: pool.successes > 0 ? "sucesso" : "falha", context };
  } else {
    outcome = total >= target ? "sucesso" : "falha";
  }
  return { formula, rolls: roll.rolls, modifier: skillBonus + modifier, total, difficulty: target, outcome, context };
}

export const DICE_TYPES = [2, 4, 6, 8, 10, 12, 20, 100];

export function formatModifier(value) {
  const rounded = Math.round(value);
  return rounded >= 0 ? `+${rounded}` : `${rounded}`;
}