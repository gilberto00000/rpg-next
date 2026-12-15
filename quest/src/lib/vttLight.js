import { cellMetrics, hexCenter } from "@/lib/vtt";

export const WALL_TYPES = [
  { value: "solid", label: "Parede sólida", blocks_vision: true, blocks_light: true, blocks_movement: true },
  { value: "transparent", label: "Parede transparente", blocks_vision: false, blocks_light: false, blocks_movement: true },
  { value: "semi", label: "Parede semitransparente", blocks_vision: false, blocks_light: true, blocks_movement: true },
  { value: "door", label: "Porta", blocks_vision: true, blocks_light: true, blocks_movement: true },
  { value: "secret", label: "Porta secreta", blocks_vision: true, blocks_light: true, blocks_movement: true },
  { value: "window", label: "Janela", blocks_vision: false, blocks_light: false, blocks_movement: true },
  { value: "gate", label: "Portão", blocks_vision: false, blocks_light: false, blocks_movement: true },
  { value: "obstacle", label: "Obstáculo parcial", blocks_vision: false, blocks_light: false, blocks_movement: true },
  { value: "magic", label: "Barreira mágica", blocks_vision: true, blocks_light: false, blocks_movement: true },
  { value: "force", label: "Campo de força", blocks_vision: false, blocks_light: false, blocks_movement: true },
];

export const VISION_TYPES = [
  { value: "normal", label: "Visão normal", multiplier: 1 },
  { value: "night", label: "Visão noturna", multiplier: 1.5 },
  { value: "dark", label: "Visão no escuro", multiplier: 2 },
  { value: "thermal", label: "Visão térmica", multiplier: 1.25 },
  { value: "supernatural", label: "Visão sobrenatural", multiplier: 1.75 },
  { value: "tech", label: "Visão tecnológica", multiplier: 1.5 },
  { value: "motion", label: "Percepção por movimento", multiplier: 1 },
  { value: "custom", label: "Visão personalizada", multiplier: 1 },
];

export const LIGHT_PRESETS = [
  { value: "torch", label: "Tocha", color: "#ffb257", radius: 5 },
  { value: "lantern", label: "Lanterna", color: "#ffd08a", radius: 7 },
  { value: "candle", label: "Vela", color: "#ffcf9b", radius: 2 },
  { value: "campfire", label: "Fogueira", color: "#ff8a3d", radius: 8 },
  { value: "sun", label: "Luz solar", color: "#fff2c8", radius: 24 },
  { value: "moon", label: "Luz lunar", color: "#bcd3ff", radius: 16 },
  { value: "lamp", label: "Lâmpada", color: "#fff6d8", radius: 9 },
  { value: "neon", label: "Luz neon", color: "#6ff0ff", radius: 6 },
  { value: "magic", label: "Fonte mágica", color: "#b48bff", radius: 7 },
  { value: "emergency", label: "Luz de emergência", color: "#ff6b6b", radius: 5 },
];

export function wallFlags(type) {
  const preset = WALL_TYPES.find((item) => item.value === type) || WALL_TYPES[0];
  return {
    blocks_vision: preset.blocks_vision,
    blocks_light: preset.blocks_light,
    blocks_movement: preset.blocks_movement,
  };
}

export const DOOR_TYPES = ["door", "secret", "gate"];

export function isDoor(wall) {
  return !!wall && DOOR_TYPES.includes(wall.type);
}

/**
 * Alterna o estado de uma porta. Aberta, ela deixa de bloquear visão, luz e
 * movimento; fechada, volta a bloquear conforme o tipo.
 */
export function toggledDoor(wall) {
  const open = !wall.open;
  const closed = wallFlags(wall.type);
  return {
    ...wall,
    open,
    blocks_vision: open ? false : closed.blocks_vision,
    blocks_light: open ? false : closed.blocks_light,
    blocks_movement: open ? false : closed.blocks_movement,
  };
}

export function wallColor(type) {
  switch (type) {
    case "transparent":
      return "#8fb7ff";
    case "semi":
      return "#a9c4e8";
    case "door":
      return "#e9c877";
    case "secret":
      return "#c98bff";
    case "window":
      return "#7cc7a1";
    case "gate":
      return "#c9b27a";
    case "obstacle":
      return "#9aa7b8";
    case "magic":
      return "#b48bff";
    case "force":
      return "#6ff0ff";
    default:
      return "#f4efe6";
  }
}

/** Interseção raio × segmento: devolve a distância até o obstáculo, ou null. */
export function rayHit(origin, dir, a, b) {
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const det = -dir.x * sy + sx * dir.y;
  if (Math.abs(det) < 1e-9) return null;
  const ox = a.x - origin.x;
  const oy = a.y - origin.y;
  const t = (-ox * sy + sx * oy) / det;
  const u = (dir.x * oy - dir.y * ox) / det;
  if (t > 0 && u >= 0 && u <= 1) return t;
  return null;
}

/**
 * Polígono de visão a partir de um ponto: raios para cada extremidade de parede
 * (com pequeno desvio para atravessar frestas) mais amostras do círculo de alcance.
 */
export function castPolygon(origin, radius, walls) {
  const angles = [];
  walls.forEach((wall) => {
    [
      { x: wall.x1, y: wall.y1 },
      { x: wall.x2, y: wall.y2 },
    ].forEach((point) => {
      const angle = Math.atan2(point.y - origin.y, point.x - origin.x);
      angles.push(angle - 0.0006, angle, angle + 0.0006);
    });
  });
  const samples = 72;
  for (let index = 0; index < samples; index += 1) angles.push((index / samples) * Math.PI * 2);
  angles.sort((a, b) => a - b);

  return angles.map((angle) => {
    const dir = { x: Math.cos(angle), y: Math.sin(angle) };
    let best = radius;
    for (const wall of walls) {
      const distance = rayHit(origin, dir, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 });
      if (distance !== null && distance < best) best = distance;
    }
    return { x: origin.x + dir.x * best, y: origin.y + dir.y * best };
  });
}

export function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;
    const intersect = yi > point.y !== yj > point.y && point.x < ((xj - xi) * (point.y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Área visível da mesa: união da visão dos tokens com o alcance das fontes de luz,
 * cada uma bloqueada pelas paredes correspondentes.
 */
export function computeVisibility({ map, tokens = [], lights = [], vision = {} }) {
  const walls = map?.walls || [];
  const visionWalls = walls.filter((wall) => wall.blocks_vision !== false);
  const lightWalls = walls.filter((wall) => wall.blocks_light !== false);
  const cell = map?.cell_size || 64;
  const baseRange = Number(vision.range) || 8;
  const polygons = [];

  tokens
    .filter((token) => token.visible !== false && token.vision_off !== true)
    .forEach((token) => {
      const type = VISION_TYPES.find((item) => item.value === (token.vision_type || vision.type || "normal"));
      const cells = Number(token.vision_range) > 0 ? Number(token.vision_range) : baseRange;
      const radius = cells * cell * (type?.multiplier || 1);
      polygons.push(castPolygon({ x: token.x, y: token.y }, radius, visionWalls));
    });

  lights
    .filter((light) => light.visible !== false)
    .forEach((light) => {
      const radius = (Number(light.radius) || 5) * cell;
      polygons.push(castPolygon({ x: light.x, y: light.y }, radius, lightWalls));
    });

  return polygons;
}

export function isPointVisible(point, polygons) {
  return polygons.some((polygon) => pointInPolygon(point, polygon));
}

/** Células já vistas pela mesa, no formato "linha:coluna". */
export function exploredCellsFor(map, polygons, known) {
  const { w, rowH } = cellMetrics(map);
  const cols = Math.max(1, map?.cols || 24);
  const rows = Math.max(1, map?.rows || 16);
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const key = `${row}:${col}`;
      if (known && known.has(key)) continue;
      const center =
        map?.grid_type === "hex" ? hexCenter(map, row, col) : { x: col * w + w / 2, y: row * rowH + rowH / 2 };
      if (isPointVisible(center, polygons)) cells.push(key);
    }
  }
  return cells;
}