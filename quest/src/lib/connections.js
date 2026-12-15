export const CONNECTION_KINDS = [
  { value: "portal", label: "Portal", color: "#b48bff" },
  { value: "door", label: "Porta", color: "#e9c877" },
  { value: "stairs", label: "Escada", color: "#c9b18a" },
  { value: "elevator", label: "Elevador", color: "#8fd0ff" },
  { value: "exit", label: "Saída", color: "#6fbf73" },
  { value: "secret", label: "Passagem secreta", color: "#8b6ad6" },
  { value: "travel", label: "Viagem", color: "#7fd6c9" },
  { value: "teleport", label: "Teletransporte", color: "#ff8ad6" },
];

export function connectionKind(value) {
  return CONNECTION_KINDS.find((item) => item.value === value) || CONNECTION_KINDS[0];
}

export function connectionRadiusPx(connection, cell) {
  return (Number(connection.radius) || 1.5) * (Number(cell) || 64);
}

export function connectionContains(connection, point, cell) {
  if (!connection) return false;
  return Math.hypot(point.x - (Number(connection.x) || 0), point.y - (Number(connection.y) || 0)) <= connectionRadiusPx(connection, cell);
}

export function defaultConnection(point) {
  return {
    id: "",
    name: "Portal",
    kind: "portal",
    x: point?.x || 0,
    y: point?.y || 0,
    radius: 1.5,
    target_map_id: "",
    target_col: 1,
    target_row: 1,
    visible: true,
    auto: true,
    player_usable: true,
  };
}