export const TERRAIN_TYPES = [
  { value: "normal", label: "Normal", color: "#8fa3b8", multiplier: 1 },
  { value: "difficult", label: "Difícil", color: "#a98457", multiplier: 2 },
  { value: "water", label: "Água", color: "#4b8fd6", multiplier: 2 },
  { value: "mud", label: "Lama", color: "#6b5a42", multiplier: 2.5 },
  { value: "ice", label: "Gelo", color: "#a8e6f0", multiplier: 1.5 },
  { value: "lava", label: "Lava", color: "#e2571f", multiplier: 2, damage: "2d6", condition: "Queimando" },
  { value: "spikes", label: "Espinhos", color: "#b8455a", multiplier: 1.5, damage: "1d6", condition: "Sangrando" },
  { value: "quicksand", label: "Areia movediça", color: "#c9a86a", multiplier: 3, condition: "Preso" },
  { value: "radioactive", label: "Radioativo", color: "#9be04a", multiplier: 1, damage: "1d4", condition: "Envenenado" },
  { value: "cursed", label: "Amaldiçoado", color: "#7b4bd6", multiplier: 1, condition: "Amaldiçoado" },
  { value: "lowgravity", label: "Baixa gravidade", color: "#7fd6c9", multiplier: 0.5 },
  { value: "vacuum", label: "Sem oxigênio", color: "#5c6b7a", multiplier: 1, damage: "1d6", condition: "Sufocando" },
  { value: "antimagic", label: "Antimagia", color: "#c0a8ff", multiplier: 1 },
  { value: "techjam", label: "Interferência tecnológica", color: "#59c3ff", multiplier: 1 },
  { value: "safe", label: "Seguro", color: "#6fbf73", multiplier: 1, heal: "1d4" },
  { value: "custom", label: "Personalizado", color: "#d5ad58", multiplier: 1 },
];

export function terrainByValue(value) {
  return TERRAIN_TYPES.find((item) => item.value === value) || TERRAIN_TYPES[0];
}

/** Região criada a partir de um terreno predefinido. */
export function regionFromPreset({ id, terrain, shape, x, y, w, h, cx, cy, r }) {
  const preset = terrainByValue(terrain);
  return {
    id,
    name: preset.label,
    terrain: preset.value,
    shape,
    x,
    y,
    w,
    h,
    cx,
    cy,
    r,
    color: preset.color,
    opacity: 0.22,
    visible: true,
    active: true,
    priority: 0,
    multiplier: preset.multiplier || 1,
    damage: preset.damage || "",
    heal: preset.heal || "",
    condition: preset.condition || "",
    description: "",
  };
}

export function regionBox(region) {
  if (region.shape === "circle") {
    const radius = Math.abs(Number(region.r) || 0);
    return { x: (Number(region.cx) || 0) - radius, y: (Number(region.cy) || 0) - radius, w: radius * 2, h: radius * 2 };
  }
  const width = Number(region.w) || 0;
  const height = Number(region.h) || 0;
  return {
    x: width < 0 ? (Number(region.x) || 0) + width : Number(region.x) || 0,
    y: height < 0 ? (Number(region.y) || 0) + height : Number(region.y) || 0,
    w: Math.abs(width),
    h: Math.abs(height),
  };
}

export function regionContains(region, point) {
  if (region.shape === "circle") {
    const radius = Math.abs(Number(region.r) || 0);
    return Math.hypot(point.x - (Number(region.cx) || 0), point.y - (Number(region.cy) || 0)) <= radius;
  }
  const box = regionBox(region);
  return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
}

/** Regiões tocadas pelo trajeto, inclusive quando ele apenas atravessa a área. */
export function regionsCrossed(regions, from, to) {
  const list = (regions || []).filter((region) => region && region.active !== false);
  if (list.length === 0) return [];
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.max(1, Math.min(140, Math.ceil(distance / 6)));
  const found = [];
  for (let index = 0; index <= steps; index += 1) {
    const point = {
      x: from.x + ((to.x - from.x) * index) / steps,
      y: from.y + ((to.y - from.y) * index) / steps,
    };
    list.forEach((region) => {
      if (!found.includes(region) && regionContains(region, point)) found.push(region);
    });
  }
  return found;
}

/** Custo de deslocamento: vale o maior multiplicador entre as regiões atravessadas. */
export function terrainCost(regions, from, to) {
  const crossed = regionsCrossed(regions, from, to);
  const multiplier = crossed.reduce((max, region) => Math.max(max, Number(region.multiplier) || 1), 0) || 1;
  return { crossed, multiplier };
}

/** Rolagem de fórmulas simples (2d6+1) sem eval. */
export function rollFormula(formula) {
  if (!formula) return 0;
  const text = String(formula).replace(/\s+/g, "").toLowerCase();
  const match = /^(\d*)d(\d+)([+-]\d+)?$/.exec(text);
  if (match) {
    const count = Math.min(50, Number(match[1]) || 1);
    const sides = Math.min(1000, Number(match[2]) || 0);
    let total = 0;
    for (let index = 0; index < count; index += 1) total += 1 + Math.floor(Math.random() * sides);
    return total + Number(match[3] || 0);
  }
  const flat = Number(text);
  return Number.isFinite(flat) ? flat : 0;
}