import { TOKEN_COLORS, cellMetrics, clamp, distanceInUnits, hexCenter, shapeBox } from "@/lib/vtt";
import { wallColor } from "@/lib/vttLight";
import { regionsCrossed } from "@/lib/terrain";

const imageCache = new Map();

export function loadImage(url) {
  if (!url) return null;
  const cached = imageCache.get(url);
  if (cached) return cached;
  const image = new window.Image();
  image.src = url;
  imageCache.set(url, image);
  return image;
}

function pathFromPoints(ctx, points) {
  if (!points || points.length === 0) return false;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length; index += 1) ctx.lineTo(points[index].x, points[index].y);
  return true;
}

export function paintDrawing(ctx, shape, preview = false) {
  const color = shape.color || "#e9c877";
  const width = Math.max(1, shape.width || 3);
  ctx.save();
  ctx.globalAlpha = preview ? 0.85 : 1;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (shape.kind === "free") {
    if (pathFromPoints(ctx, shape.points)) ctx.stroke();
  } else if (shape.kind === "line" || shape.kind === "arrow") {
    const [a, b] = shape.points || [];
    if (a && b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      if (shape.kind === "arrow") {
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const head = Math.max(9, width * 3.2);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - head * Math.cos(angle - Math.PI / 7), b.y - head * Math.sin(angle - Math.PI / 7));
        ctx.lineTo(b.x - head * Math.cos(angle + Math.PI / 7), b.y - head * Math.sin(angle + Math.PI / 7));
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (shape.kind === "rect") {
    ctx.strokeRect(
      Math.min(shape.x, shape.x + shape.w),
      Math.min(shape.y, shape.y + shape.h),
      Math.abs(shape.w),
      Math.abs(shape.h),
    );
  } else if (shape.kind === "circle") {
    ctx.beginPath();
    ctx.arc(shape.cx, shape.cy, Math.abs(shape.r), 0, Math.PI * 2);
    ctx.stroke();
  } else if (shape.kind === "text") {
    ctx.font = `600 ${Math.max(14, width * 5)}px Inter, ui-sans-serif, sans-serif`;
    ctx.fillText(shape.text || "texto", shape.x, shape.y);
  } else if (shape.kind === "marker") {
    ctx.beginPath();
    ctx.arc(shape.x, shape.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(0,0,0,0.45)";
    ctx.stroke();
  }
  ctx.restore();
}

export function paintFogShape(ctx, shape, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (shape.kind === "brush") {
    ctx.lineWidth = Math.max(8, shape.width || 48);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (pathFromPoints(ctx, shape.points)) ctx.stroke();
  } else if (shape.kind === "circle") {
    ctx.beginPath();
    ctx.arc(shape.cx, shape.cy, Math.abs(shape.r), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillRect(
      Math.min(shape.x, shape.x + shape.w),
      Math.min(shape.y, shape.y + shape.h),
      Math.abs(shape.w),
      Math.abs(shape.h),
    );
  }
  ctx.restore();
}

function hexPath(ctx, cx, cy, s) {
  ctx.beginPath();
  for (let index = 0; index < 6; index += 1) {
    const angle = (Math.PI / 180) * (60 * index - 30);
    const x = cx + s * Math.cos(angle);
    const y = cy + s * Math.sin(angle);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function drawGrid(ctx, map, world) {
  const { w, rowH, s } = cellMetrics(map);
  ctx.save();
  ctx.strokeStyle = "rgba(244,239,230,0.14)";
  ctx.lineWidth = 1;
  if (map.grid_type === "hex") {
    const cols = Math.max(1, map.cols || 24);
    const rows = Math.max(1, map.rows || 16);
    for (let row = 0; row < rows; row += 1) {
      const offset = row % 2 === 1 ? w / 2 : 0;
      for (let col = 0; col < cols; col += 1) {
        hexPath(ctx, col * w + offset + w / 2, row * rowH + s, s);
        ctx.stroke();
      }
    }
  } else {
    for (let x = 0; x <= world.width; x += w) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, world.height);
      ctx.stroke();
    }
    for (let y = 0; y <= world.height; y += rowH) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(world.width, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawFogLayer(ctx, offscreen, world, shapes, asPlayer) {
  const width = Math.max(1, Math.ceil(world.width));
  const height = Math.max(1, Math.ceil(world.height));
  if (offscreen.width !== width || offscreen.height !== height) {
    offscreen.width = width;
    offscreen.height = height;
  }
  const octx = offscreen.getContext("2d");
  octx.clearRect(0, 0, width, height);
  octx.fillStyle = asPlayer ? "rgba(7,6,12,0.985)" : "rgba(7,6,12,0.84)";
  octx.fillRect(0, 0, width, height);
  octx.globalCompositeOperation = "destination-out";
  shapes.filter((shape) => shape.op !== "hide").forEach((shape) => paintFogShape(octx, shape, "#000"));
  octx.globalCompositeOperation = "source-over";
  shapes.filter((shape) => shape.op === "hide").forEach((shape) => paintFogShape(octx, shape, "rgba(7,6,12,0.985)"));
  ctx.drawImage(offscreen, 0, 0);
}

export function drawToken(ctx, map, token, options) {
  const { size } = cellMetrics(map);
  const radius = (Math.max(0.5, token.size || 1) * size) / 2;
  const color = TOKEN_COLORS[token.kind] || TOKEN_COLORS.npc;
  const hp = options.hp || { current: 0, max: 0 };

  ctx.save();
  ctx.translate(token.x, token.y);
  ctx.globalAlpha = options.asPlayer ? 1 : token.visible === false ? 0.45 : 1;

  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(12,10,20,0.9)";
  ctx.fill();

  const image = loadImage(token.image_url);
  if (image && image.complete && image.naturalWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.rotate(((token.rotation || 0) * Math.PI) / 180);
    ctx.drawImage(image, -radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = `${color}33`;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.font = `600 ${Math.max(11, radius * 0.85)}px Inter, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText((token.name || "?").slice(0, 2).toUpperCase(), 0, 1);
  }

  ctx.lineWidth = options.selected ? 3.5 : 2;
  ctx.strokeStyle = options.selected ? "#e9c877" : color;
  if (!options.asPlayer && token.visible === false) ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (options.active) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(233,200,119,0.9)";
    ctx.beginPath();
    ctx.arc(0, 0, radius + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  const max = Number(hp.max) || 0;
  if (max > 0) {
    const ratio = clamp((Number(hp.current) || 0) / max, 0, 1);
    const barWidth = radius * 2;
    const barY = radius + 5;
    ctx.fillStyle = "rgba(6,5,10,0.75)";
    ctx.fillRect(-radius, barY, barWidth, 4);
    ctx.fillStyle = ratio < 0.3 ? "#e0715f" : "#7cc7a1";
    ctx.fillRect(-radius, barY, barWidth * ratio, 4);
  }

  (token.conditions || []).slice(0, 5).forEach((condition, index) => {
    ctx.beginPath();
    ctx.arc(-radius + 5 + index * 9, -radius + 2, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#e9c877";
    ctx.fill();
  });

  ctx.restore();
}

export function paintRuler(ctx, map, preview, zoom) {
  const { a, b } = preview;
  ctx.save();
  ctx.strokeStyle = "#e9c877";
  ctx.lineWidth = 2 / zoom;
  ctx.setLineDash([8 / zoom, 5 / zoom]);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const distance = distanceInUnits(map, a, b);
  const crossed = regionsCrossed(map.regions || [], a, b);
  const multiplier = crossed.reduce((max, region) => Math.max(max, Number(region.multiplier) || 1), 1);
  const base = `${distance.toFixed(1).replace(".", ",")} ${map.scale_unit || ""}`.trim();
  const label =
    multiplier > 1
      ? `${base} · custo ${(distance * multiplier).toFixed(1).replace(".", ",")}`
      : base;
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  ctx.font = `600 ${12 / zoom}px Inter, sans-serif`;
  const textWidth = ctx.measureText(label).width;
  ctx.fillStyle = "rgba(9,7,15,0.88)";
  ctx.fillRect(midX - textWidth / 2 - 6 / zoom, midY - 22 / zoom, textWidth + 12 / zoom, 18 / zoom);
  ctx.fillStyle = "#e9c877";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, midX, midY - 13 / zoom);
  ctx.restore();
}

export function paintFogPreview(ctx, preview, zoom) {
  ctx.save();
  ctx.globalAlpha = 0.35;
  paintFogShape(ctx, preview, preview.op === "hide" ? "#e0715f" : "#e9c877");
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.9;
  ctx.setLineDash([6, 4]);
  ctx.strokeStyle = preview.op === "hide" ? "#e0715f" : "#e9c877";
  ctx.lineWidth = 1.5 / zoom;
  const box = shapeBox(preview);
  ctx.strokeRect(box.x, box.y, box.w, box.h);
  ctx.restore();
}

function hexToRgba(hex, alpha) {
  const value = String(hex || "#d5ad58").replace("#", "");
  const full = value.length === 3 ? value.split("").map((char) => char + char).join("") : value;
  const int = parseInt(full, 16);
  const r = (int >> 16) & 255;
  const g = (int >> 8) & 255;
  const b = int & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function regionPath(ctx, region) {
  if (region.shape === "circle") {
    ctx.arc(region.cx, region.cy, Math.abs(Number(region.r) || 0), 0, Math.PI * 2);
    return;
  }
  const width = Number(region.w) || 0;
  const height = Number(region.h) || 0;
  const x = width < 0 ? region.x + width : region.x;
  const y = height < 0 ? region.y + height : region.y;
  ctx.rect(x, y, Math.abs(width), Math.abs(height));
}

export function drawRegions(ctx, regions, zoom = 1) {
  if (!regions || regions.length === 0) return;
  const ordered = [...regions].sort((a, b) => (Number(a.priority) || 0) - (Number(b.priority) || 0));
  ordered.forEach((region) => {
    const color = region.color || "#d5ad58";
    const opacity = region.opacity === undefined ? 0.22 : Number(region.opacity);
    ctx.save();
    ctx.beginPath();
    regionPath(ctx, region);
    ctx.fillStyle = hexToRgba(color, opacity);
    ctx.fill();
    ctx.strokeStyle = hexToRgba(color, 0.8);
    ctx.lineWidth = 2 / zoom;
    ctx.setLineDash([6 / zoom, 4 / zoom]);
    ctx.stroke();
    ctx.restore();

    if (!region.name) return;
    const box = region.shape === "circle"
      ? { x: region.cx - Math.abs(Number(region.r) || 0), y: region.cy - Math.abs(Number(region.r) || 0) }
      : { x: Math.min(region.x, region.x + (Number(region.w) || 0)), y: Math.min(region.y, region.y + (Number(region.h) || 0)) };
    ctx.save();
    ctx.fillStyle = hexToRgba(color, 0.95);
    ctx.font = `${11 / zoom}px Inter, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(region.name, box.x + 5 / zoom, box.y + 5 / zoom);
    ctx.restore();
  });
}

export function paintRegionPreview(ctx, preview, zoom = 1) {
  if (!preview) return;
  ctx.save();
  ctx.beginPath();
  regionPath(ctx, preview);
  ctx.fillStyle = "rgba(213,173,88,0.22)";
  ctx.fill();
  ctx.strokeStyle = "#d5ad58";
  ctx.lineWidth = 2 / zoom;
  ctx.setLineDash([7 / zoom, 4 / zoom]);
  ctx.stroke();
  ctx.restore();
}

export function drawConnections(ctx, connections, cell, zoom = 1) {
  if (!connections || connections.length === 0) return;
  connections.forEach((link) => {
    const radius = (Number(link.radius) || 1.5) * (Number(cell) || 64);
    ctx.save();
    ctx.beginPath();
    ctx.arc(link.x, link.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(180,139,255,0.16)";
    ctx.fill();
    ctx.strokeStyle = "#b48bff";
    ctx.lineWidth = 2 / zoom;
    ctx.setLineDash([5 / zoom, 5 / zoom]);
    ctx.stroke();
    ctx.restore();
  });
}

export function drawWalls(ctx, walls, zoom) {
  if (!walls || walls.length === 0) return;
  ctx.save();
  ctx.lineWidth = 3 / zoom;
  ctx.lineCap = "round";
  walls.forEach((wall) => {
    ctx.strokeStyle = wallColor(wall.type);
    ctx.globalAlpha = wall.blocks_vision === false ? 0.55 : 0.95;
    if (wall.open) {
      ctx.globalAlpha = 0.3;
      ctx.setLineDash([2 / zoom, 7 / zoom]);
    } else if (wall.blocks_vision === false) {
      ctx.setLineDash([7 / zoom, 5 / zoom]);
    }
    ctx.beginPath();
    ctx.moveTo(wall.x1, wall.y1);
    ctx.lineTo(wall.x2, wall.y2);
    ctx.stroke();
    ctx.setLineDash([]);
  });
  ctx.restore();
}

export function drawLights(ctx, map, lights, zoom) {
  if (!lights || lights.length === 0) return;
  const cell = map?.cell_size || 64;
  lights.forEach((light) => {
    ctx.save();
    ctx.globalAlpha = light.visible === false ? 0.35 : 0.95;
    ctx.fillStyle = light.color || "#ffb257";
    ctx.beginPath();
    ctx.arc(light.x, light.y, Math.max(4, 7 / zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = light.color || "#ffb257";
    ctx.setLineDash([6 / zoom, 6 / zoom]);
    ctx.lineWidth = 1.5 / zoom;
    ctx.beginPath();
    ctx.arc(light.x, light.y, (Number(light.radius) || 5) * cell, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

export function drawLightGlow(ctx, map, lights) {
  if (!lights || lights.length === 0) return;
  const cell = map?.cell_size || 64;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  lights
    .filter((light) => light.visible !== false)
    .forEach((light) => {
      const radius = (Number(light.radius) || 5) * cell;
      const gradient = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, radius);
      gradient.addColorStop(0, `${light.color || "#ffb257"}55`);
      gradient.addColorStop(0.55, `${light.color || "#ffb257"}1f`);
      gradient.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(light.x, light.y, radius, 0, Math.PI * 2);
      ctx.fill();
    });
  ctx.restore();
}

/**
 * Máscara de visão: áreas desconhecidas ficam quase opacas, áreas exploradas
 * aparecem atenuadas e a área visível agora fica limpa.
 */
export function drawVisionMask(ctx, offscreen, map, world, polygons, explored) {
  const width = Math.max(1, Math.ceil(world.width));
  const height = Math.max(1, Math.ceil(world.height));
  if (offscreen.width !== width || offscreen.height !== height) {
    offscreen.width = width;
    offscreen.height = height;
  }
  const octx = offscreen.getContext("2d");
  octx.clearRect(0, 0, width, height);
  octx.fillStyle = "rgba(6,5,12,0.985)";
  octx.fillRect(0, 0, width, height);
  octx.globalCompositeOperation = "destination-out";

  const { w, s } = cellMetrics(map);
  const rowH = cellMetrics(map).rowH;
  octx.globalAlpha = 0.3;
  (explored || []).forEach((key) => {
    const [row, col] = String(key).split(":").map(Number);
    if (Number.isNaN(row) || Number.isNaN(col)) return;
    if (map?.grid_type === "hex") {
      const center = hexCenter(map, row, col);
      hexPath(octx, center.x, center.y, s);
      octx.fill();
    } else {
      octx.fillRect(col * w, row * rowH, w, rowH);
    }
  });

  octx.globalAlpha = 1;
  (polygons || []).forEach((polygon) => {
    if (!polygon || polygon.length < 3) return;
    octx.beginPath();
    polygon.forEach((point, index) => {
      if (index === 0) octx.moveTo(point.x, point.y);
      else octx.lineTo(point.x, point.y);
    });
    octx.closePath();
    octx.fill();
  });

  octx.globalCompositeOperation = "source-over";
  ctx.drawImage(offscreen, 0, 0);
}