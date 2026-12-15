export const GRID_TYPES = [
  { value: "square", label: "Quadrada" },
  { value: "hex", label: "Hexagonal" },
  { value: "none", label: "Sem grade" },
];

export const MAP_UNITS = ["m", "km", "pés", "quadrados", "unidades"];

export const TOKEN_KINDS = [
  { value: "character", label: "Personagem" },
  { value: "npc", label: "NPC" },
  { value: "enemy", label: "Inimigo" },
  { value: "creature", label: "Criatura" },
  { value: "summon", label: "Invocação" },
  { value: "object", label: "Objeto" },
  { value: "vehicle", label: "Veículo" },
];

export const TOKEN_COLORS = {
  character: "#7cc7a1",
  npc: "#8fb7ff",
  enemy: "#e0715f",
  creature: "#c98bff",
  summon: "#6fd6d0",
  object: "#c9b27a",
  vehicle: "#9aa7b8",
};

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function gridLabel(map) {
  return GRID_TYPES.find((item) => item.value === map?.grid_type)?.label || "Quadrada";
}

/** Medidas da grade em pixels de mundo. */
export function cellMetrics(map) {
  const size = map?.cell_size || 64;
  if (map?.grid_type === "hex") {
    const s = size / Math.sqrt(3);
    return { size, s, w: size, rowH: 1.5 * s };
  }
  return { size, s: size / 2, w: size, rowH: size };
}

export function mapPixelSize(map) {
  const cols = Math.max(1, map?.cols || 24);
  const rows = Math.max(1, map?.rows || 16);
  const { w, rowH, s } = cellMetrics(map);
  if (map?.grid_type === "hex") {
    return { width: cols * w + w / 2, height: rows * rowH + s * 2 };
  }
  return { width: cols * w, height: rows * rowH };
}

export function hexCenter(map, row, col) {
  const { w, rowH, s } = cellMetrics(map);
  const offset = Math.abs(row % 2) === 1 ? w / 2 : 0;
  return { x: col * w + offset + w / 2, y: row * rowH + s };
}

/** Ajusta um ponto ao centro da célula (quadrada) ou hexágono mais próximo. */
export function snapPoint(map, point) {
  if (!map || map.grid_type === "none") return { x: point.x, y: point.y };
  const { w, rowH, s } = cellMetrics(map);
  if (map.grid_type === "hex") {
    const row = Math.max(0, Math.round((point.y - s) / rowH));
    const offset = Math.abs(row % 2) === 1 ? w / 2 : 0;
    const col = Math.max(0, Math.round((point.x - offset - w / 2) / w));
    return hexCenter(map, row, col);
  }
  const col = Math.max(0, Math.floor(point.x / w));
  const row = Math.max(0, Math.floor(point.y / rowH));
  return { x: col * w + w / 2, y: row * rowH + rowH / 2 };
}

function cubeFromPoint(map, point) {
  const { w, rowH, s } = cellMetrics(map);
  const row = Math.max(0, Math.round((point.y - s) / rowH));
  const offset = Math.abs(row % 2) === 1 ? w / 2 : 0;
  const col = Math.max(0, Math.round((point.x - offset - w / 2) / w));
  const x = col - (row - (row % 2)) / 2;
  const z = row;
  return { x, y: -x - z, z };
}

/** Distância entre dois pontos na unidade configurada pelo mestre. */
export function distanceInUnits(map, a, b) {
  const scale = Number(map?.scale_value) || 1;
  const { w, rowH } = cellMetrics(map);
  if (!a || !b) return 0;
  if (map?.grid_type === "hex") {
    const A = cubeFromPoint(map, a);
    const B = cubeFromPoint(map, b);
    const cells = Math.max(Math.abs(A.x - B.x), Math.abs(A.y - B.y), Math.abs(A.z - B.z));
    return cells * scale;
  }
  if (map?.grid_type === "square") {
    const cells = Math.hypot((b.x - a.x) / w, (b.y - a.y) / rowH);
    return cells * scale;
  }
  return (Math.hypot(b.x - a.x, b.y - a.y) / (w || 1)) * scale;
}

/** Caixa delimitadora de um desenho ou área de névoa, usada pela borracha. */
export function shapeBox(shape) {
  if (!shape) return { x: 0, y: 0, w: 0, h: 0 };
  if (shape.kind === "rect") {
    return {
      x: Math.min(shape.x, shape.x + (shape.w || 0)),
      y: Math.min(shape.y, shape.y + (shape.h || 0)),
      w: Math.abs(shape.w || 0),
      h: Math.abs(shape.h || 0),
    };
  }
  if (shape.kind === "circle") {
    const r = Math.abs(shape.r || 0);
    return { x: shape.cx - r, y: shape.cy - r, w: r * 2, h: r * 2 };
  }
  if (shape.kind === "text") {
    const text = shape.text || "";
    return { x: shape.x, y: shape.y - 20, w: Math.max(40, text.length * 9), h: 28 };
  }
  if (shape.kind === "marker") {
    return { x: shape.x - 14, y: shape.y - 14, w: 28, h: 28 };
  }
  const points = shape.points || [];
  if (!points.length) return { x: shape.x || 0, y: shape.y || 0, w: 0, h: 0 };
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const pad = Math.max(6, (shape.width || 0) / 2);
  return {
    x: Math.min(...xs) - pad,
    y: Math.min(...ys) - pad,
    w: Math.max(...xs) - Math.min(...xs) + pad * 2,
    h: Math.max(...ys) - Math.min(...ys) + pad * 2,
  };
}

export function pointInBox(box, point) {
  return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
}

export function newId(prefix) {
  const random = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}