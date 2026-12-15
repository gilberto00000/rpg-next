import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cellMetrics, clamp, mapPixelSize, pointInBox, shapeBox, snapPoint } from "@/lib/vtt";
import { computeVisibility, exploredCellsFor, isPointVisible } from "@/lib/vttLight";
import {
  drawConnections,
  drawFogLayer,
  drawGrid,
  drawLightGlow,
  drawLights,
  drawRegions,
  drawToken,
  drawVisionMask,
  drawWalls,
  loadImage,
  paintDrawing,
  paintFogPreview,
  paintRegionPreview,
  paintRuler,
} from "@/lib/vttRender";

function distanceToSegment(point, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / length));
  return Math.hypot(point.x - (a.x + t * dx), point.y - (a.y + t * dy));
}

export default function VttCanvas({
  map,
  view,
  onViewChange,
  tool,
  style,
  textValue,
  wallType,
  regionType,
  regionShape,
  userId,
  isGm,
  playerView,
  selectedId,
  onSelect,
  onTokenMove,
  onAddShape,
  onAddWall,
  onAddRegion,
  onAddConnection,
  onAddLight,
  onErase,
  onExplored,
  hpFor,
  activeCharacterId,
  onResize,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const fogCanvasRef = useRef(null);
  const maskCanvasRef = useRef(null);
  const gestureRef = useRef(null);
  const dragRef = useRef(null);
  const erasedRef = useRef(new Set());
  const [size, setSize] = useState({ w: 900, h: 560 });
  const [preview, setPreview] = useState(null);
  const [dragToken, setDragToken] = useState(null);
  const [, setTick] = useState(0);

  const zoom = view?.zoom || 1;
  const tokens = map?.tokens || [];
  const drawings = map?.drawings || [];
  const fogShapes = map?.fog_shapes || [];
  const walls = map?.walls || [];
  const lights = map?.lights || [];
  const regions = map?.regions || [];
  const connections = map?.connections || [];
  const vision = map?.vision || {};
  const visionOn = !!vision.enabled;
  const layers = map?.layers || {};
  const asPlayer = playerView || !isGm;

  const visionSignature = useMemo(
    () =>
      JSON.stringify({
        w: walls.map((wall) => [
          Math.round(wall.x1),
          Math.round(wall.y1),
          Math.round(wall.x2),
          Math.round(wall.y2),
          wall.blocks_vision !== false,
          wall.blocks_light !== false,
        ]),
        l: lights.map((light) => [
          Math.round(light.x),
          Math.round(light.y),
          Number(light.radius) || 0,
          light.visible !== false,
        ]),
        t: tokens.map((token) => [
          Math.round(token.x),
          Math.round(token.y),
          Number(token.vision_range) || 0,
          token.vision_type || "",
          token.visible !== false,
        ]),
        v: [vision.range, vision.type],
        g: [map?.grid_type, map?.cell_size],
      }),
    [walls, lights, tokens, vision.range, vision.type, map?.grid_type, map?.cell_size],
  );

  const polygons = useMemo(
    () => (visionOn ? computeVisibility({ map, tokens, lights, vision }) : []),
    [visionSignature, visionOn],
  );

  const exploredSet = useMemo(() => new Set(map?.explored || []), [map?.explored]);
  const hasViewers = polygons.length > 0;

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return undefined;
    const update = () => {
      const rect = element.getBoundingClientRect();
      setSize({ w: Math.max(240, Math.round(rect.width)), h: Math.max(240, Math.round(rect.height)) });
      onResize?.({ width: rect.width, height: rect.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [onResize]);

  useEffect(() => {
    if (!visionOn || !isGm || !map?.id || polygons.length === 0) return;
    const missing = exploredCellsFor(map, polygons, exploredSet);
    if (missing.length === 0) return;
    onExplored?.(missing);
  }, [polygons, visionOn, isGm, map?.id, exploredSet, onExplored]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(size.w * dpr);
    canvas.height = Math.round(size.h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.fillStyle = "#0b0912";
    ctx.fillRect(0, 0, size.w, size.h);
    if (!map) return;

    const world = mapPixelSize(map);
    ctx.save();
    ctx.translate(-view.x * zoom, -view.y * zoom);
    ctx.scale(zoom, zoom);

    if (layers.background !== false) {
      const image = loadImage(map.image_url);
      if (image && image.complete && image.naturalWidth > 0) {
        ctx.drawImage(image, 0, 0, world.width, world.height);
      } else {
        if (image && !image.complete) image.onload = () => setTick((value) => value + 1);
        ctx.fillStyle = "rgba(244,239,230,0.04)";
        ctx.fillRect(0, 0, world.width, world.height);
      }
    }

    if (map.grid_type !== "none") drawGrid(ctx, map, world);

    if (layers.regions !== false && regions.length > 0) {
      drawRegions(ctx, asPlayer ? regions.filter((region) => region.visible !== false) : regions, zoom);
    }

    if (connections.length > 0) {
      drawConnections(
        ctx,
        asPlayer ? connections.filter((link) => link.visible !== false) : connections,
        Number(map.cell_size) || 64,
        zoom,
      );
    }

    if (layers.drawings !== false) {
      drawings.forEach((shape) => {
        if (asPlayer && shape.visible === false) return;
        paintDrawing(ctx, shape);
      });
    }

    for(const item of [...(map.objects||[]),...(map.traps||[])]){
      ctx.save();
      ctx.fillStyle=item.kind==="Armadilha"?"#ffb45b":"#aaf8e0";
      ctx.beginPath();
      ctx.arc(item.x,item.y,8/zoom,0,Math.PI*2);
      ctx.fill();
      ctx.font=(12/zoom)+"px sans-serif";
      ctx.fillText(item.name,item.x+12/zoom,item.y+4/zoom);
      ctx.restore();
    }
    if (visionOn) {
      drawLightGlow(ctx, map, lights);
      if (asPlayer) {
        if (!maskCanvasRef.current) maskCanvasRef.current = document.createElement("canvas");
        drawVisionMask(ctx, maskCanvasRef.current, map, world, polygons, map.explored);
      }
    }

    if (map.fog_enabled && layers.fog !== false) {
      if (!fogCanvasRef.current) fogCanvasRef.current = document.createElement("canvas");
      drawFogLayer(ctx, fogCanvasRef.current, world, fogShapes, asPlayer);
    }

    if (layers.tokens !== false) {
      tokens.forEach((token) => {
        if (asPlayer && token.visible === false) return;
        if (asPlayer && visionOn && !isPointVisible(token, polygons)) return;
        const live = dragRef.current && dragRef.current.id === token.id ? { ...token, ...dragRef.current } : token;
        drawToken(ctx, map, live, {
          asPlayer,
          selected: selectedId === token.id,
          hp: hpFor ? hpFor(token) : null,
          active: !!activeCharacterId && token.character_id === activeCharacterId,
        });
      });
    }

    if (isGm) {
      drawWalls(ctx, walls, zoom);
      drawLights(ctx, map, lights, zoom);
    }

    if (preview && preview.layer === "draw") {
      paintDrawing(ctx, { ...preview, color: style.color, width: style.width, visible: true }, true);
    }
    if (preview && preview.layer === "fog") paintFogPreview(ctx, preview, zoom);
    if (preview && preview.layer === "region") paintRegionPreview(ctx, preview, zoom);
    if (preview && preview.layer === "ruler") paintRuler(ctx, map, preview, zoom);
    if (preview && preview.layer === "wall") {
      ctx.save();
      ctx.strokeStyle = "#e9c877";
      ctx.lineWidth = 3 / zoom;
      ctx.setLineDash([8 / zoom, 5 / zoom]);
      ctx.beginPath();
      ctx.moveTo(preview.a.x, preview.a.y);
      ctx.lineTo(preview.b.x, preview.b.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }, [
    map,
    map?.image_url,
    map?.explored,
    view,
    zoom,
    size,
    preview,
    dragToken,
    selectedId,
    layers,
    drawings,
    fogShapes,
    tokens,
    walls,
    lights,
    polygons,
    visionOn,
    asPlayer,
    isGm,
    style,
    hpFor,
    activeCharacterId,
    regions,
    connections,
  ]);

  const toWorld = useCallback(
    (clientX, clientY) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      return { x: (clientX - rect.left) / zoom + view.x, y: (clientY - rect.top) / zoom + view.y };
    },
    [view, zoom],
  );

  const hitToken = useCallback(
    (point) => {
      const { size: cell } = cellMetrics(map);
      for (let index = tokens.length - 1; index >= 0; index -= 1) {
        const token = tokens[index];
        if (asPlayer && token.visible === false) continue;
        const radius = (Math.max(0.5, token.size || 1) * cell) / 2;
        if (Math.hypot(token.x - point.x, token.y - point.y) <= radius) return token;
      }
      return null;
    },
    [map, tokens, asPlayer],
  );

  const eraseAt = useCallback(
    (point) => {
      const drawTarget = [...drawings].reverse().find((shape) => pointInBox(shapeBox(shape), point));
      if (drawTarget && !erasedRef.current.has(drawTarget.id)) {
        erasedRef.current.add(drawTarget.id);
        onErase?.({ layer: "draw", id: drawTarget.id });
        return;
      }
      if (!isGm) return;
      const wallTarget = [...walls]
        .reverse()
        .find(
          (wall) =>
            distanceToSegment(point, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }) < 10 / zoom,
        );
      if (wallTarget && !erasedRef.current.has(wallTarget.id)) {
        erasedRef.current.add(wallTarget.id);
        onErase?.({ layer: "wall", id: wallTarget.id });
        return;
      }
      const fogTarget = [...fogShapes].reverse().find((shape) => pointInBox(shapeBox(shape), point));
      if (fogTarget && !erasedRef.current.has(fogTarget.id)) {
        erasedRef.current.add(fogTarget.id);
        onErase?.({ layer: "fog", id: fogTarget.id });
      }
    },
    [drawings, fogShapes, walls, isGm, onErase, zoom],
  );

  const buildPreview = useCallback(
    (gesture, point) => {
      const base = { layer: gesture.type === "fog" ? "fog" : "draw", kind: gesture.kind, op: gesture.op };
      if (gesture.kind === "rect") {
        return {
          ...base,
          x: gesture.start.x,
          y: gesture.start.y,
          w: point.x - gesture.start.x,
          h: point.y - gesture.start.y,
        };
      }
      if (gesture.kind === "circle") {
        return {
          ...base,
          cx: gesture.start.x,
          cy: gesture.start.y,
          r: Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y),
        };
      }
      if (gesture.kind === "line" || gesture.kind === "arrow") {
        return { ...base, points: [gesture.start, point] };
      }
      return { ...base, points: gesture.points, width: gesture.type === "fog" ? 48 : style.width };
    },
    [style.width],
  );

  const handlePointerDown = (event) => {
    if (!map) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture?.(event.pointerId);
    erasedRef.current = new Set();
    const point = toWorld(event.clientX, event.clientY);
    const panRequested = tool === "pan" || event.button === 1 || event.shiftKey;

    if (panRequested) {
      gestureRef.current = { type: "pan", clientX: event.clientX, clientY: event.clientY, view: { ...view } };
      return;
    }

    if (tool === "select") {
      const token = hitToken(point);
      if (token) {
        onSelect?.(token.id);
        const allowed = isGm || (map.player_move !== false && token.owner_id === userId);
        if (allowed && !token.locked) {
          gestureRef.current = {
            type: "token",
            id: token.id,
            start: point,
            origin: { x: token.x, y: token.y },
            moved: false,
          };
        }
        return;
      }
      onSelect?.(null);
      gestureRef.current = { type: "pan", clientX: event.clientX, clientY: event.clientY, view: { ...view } };
      return;
    }

    if (tool === "ruler") {
      gestureRef.current = { type: "ruler", start: point };
      setPreview({ layer: "ruler", a: point, b: point });
      return;
    }

    if (tool === "erase") {
      gestureRef.current = { type: "erase" };
      eraseAt(point);
      return;
    }

    if (tool === "wall") {
      gestureRef.current = { type: "wall", start: point };
      setPreview({ layer: "wall", a: point, b: point });
      return;
    }

    if (tool === "light") {
      if (!isGm) return;
      const snapped = snapPoint(map, point);
      onAddLight?.({ x: snapped.x, y: snapped.y });
      return;
    }

    if (tool === "connection") {
      if (!isGm) return;
      onAddConnection?.({ x: point.x, y: point.y });
      return;
    }

    if (tool === "region") {
      if (!isGm) return;
      const shape = regionShape || "rect";
      gestureRef.current = { type: "region", shape, start: point };
      setPreview({ layer: "region", shape, x: point.x, y: point.y, w: 0, h: 0, cx: point.x, cy: point.y, r: 0 });
      return;
    }

    if (tool.startsWith("fog-")) {
      const [, op, kind] = tool.split("-");
      const gesture = { type: "fog", op, kind, start: point, points: [point] };
      gestureRef.current = gesture;
      setPreview(buildPreview(gesture, point));
      return;
    }

    if (tool.startsWith("draw-")) {
      const kind = tool.slice(5);
      const gesture = { type: "draw", kind, start: point, points: [point] };
      gestureRef.current = gesture;
      setPreview({ ...buildPreview(gesture, point), text: textValue });
    }
  };

  const handlePointerMove = (event) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    const point = toWorld(event.clientX, event.clientY);

    if (gesture.type === "pan") {
      onViewChange({
        x: gesture.view.x - (event.clientX - gesture.clientX) / zoom,
        y: gesture.view.y - (event.clientY - gesture.clientY) / zoom,
        zoom,
      });
      return;
    }
    if (gesture.type === "token") {
      const raw = {
        x: gesture.origin.x + (point.x - gesture.start.x),
        y: gesture.origin.y + (point.y - gesture.start.y),
      };
      const snapped = snapPoint(map, raw);
      dragRef.current = { id: gesture.id, x: snapped.x, y: snapped.y };
      setDragToken(dragRef.current);
      gesture.moved = true;
      return;
    }
    if (gesture.type === "ruler") {
      setPreview({ layer: "ruler", a: gesture.start, b: point });
      return;
    }
    if (gesture.type === "wall") {
      setPreview({ layer: "wall", a: gesture.start, b: point });
      return;
    }
    if (gesture.type === "erase") {
      eraseAt(point);
      return;
    }
    if (gesture.type === "region") {
      setPreview(
        gesture.shape === "circle"
          ? {
              layer: "region",
              shape: "circle",
              cx: gesture.start.x,
              cy: gesture.start.y,
              r: Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y),
            }
          : {
              layer: "region",
              shape: "rect",
              x: gesture.start.x,
              y: gesture.start.y,
              w: point.x - gesture.start.x,
              h: point.y - gesture.start.y,
            },
      );
      return;
    }
    if (gesture.type === "fog" || gesture.type === "draw") {
      gesture.points = [...gesture.points, point];
      setPreview(buildPreview(gesture, point));
    }
  };

  const handlePointerUp = () => {
    const gesture = gestureRef.current;
    gestureRef.current = null;
    if (!gesture) return;

    if (gesture.type === "token") {
      if (gesture.moved && dragRef.current) {
        onTokenMove?.(gesture.id, { x: dragRef.current.x, y: dragRef.current.y });
      }
      dragRef.current = null;
      setDragToken(null);
      return;
    }

    if (gesture.type === "ruler") return;

    if (gesture.type === "wall") {
      const line = preview;
      setPreview(null);
      if (!line) return;
      const length = Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y);
      if (length < 8) return;
      onAddWall?.({
        x1: line.a.x,
        y1: line.a.y,
        x2: line.b.x,
        y2: line.b.y,
        type: wallType || "solid",
      });
      return;
    }

    if (gesture.type === "region") {
      const shape = preview;
      setPreview(null);
      if (!shape) return;
      const width = shape.shape === "circle" ? Math.abs(shape.r) * 2 : Math.abs(shape.w);
      const height = shape.shape === "circle" ? Math.abs(shape.r) * 2 : Math.abs(shape.h);
      if (width < 12 || height < 12) return;
      onAddRegion?.({ ...shape, terrain: regionType });
      return;
    }

    if (gesture.type === "fog" || gesture.type === "draw") {
      const lastPoint = gesture.points[gesture.points.length - 1] || gesture.start;
      const shape = { ...buildPreview(gesture, lastPoint), text: textValue };
      setPreview(null);
      if (!shape) return;
      const box = shapeBox(shape);
      if (gesture.kind !== "text" && gesture.kind !== "marker" && box.w < 4 && box.h < 4) return;
      onAddShape?.(shape);
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (event) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const world = { x: sx / zoom + view.x, y: sy / zoom + view.y };
      const nextZoom = clamp(zoom * Math.exp(-event.deltaY * 0.0015), 0.2, 4);
      onViewChange({ x: world.x - sx / nextZoom, y: world.y - sy / nextZoom, zoom: nextZoom });
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [view, zoom, onViewChange]);

  const cursor =
    tool === "pan" ? "grab" : tool === "select" ? "default" : tool === "erase" ? "cell" : "crosshair";

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden rounded-2xl border border-border/70 bg-[#0b0912]"
    >
      <canvas
        ref={canvasRef}
        style={{ width: size.w, height: size.h, cursor, touchAction: "none" }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(event) => event.preventDefault()}
      />
      {!map?.image_url && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="rounded-lg border border-border/60 bg-background/80 px-3 py-2 text-xs text-muted-foreground">
            Nenhuma imagem de fundo — envie uma no gerenciador de mapas.
          </p>
        </div>
      )}
      {visionOn && asPlayer && !hasViewers && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
          <p className="rounded-lg border border-border/60 bg-background/90 px-3 py-2 text-center text-xs text-muted-foreground">
            Nenhum token com visão neste mapa — posicione um token ou peça ao mestre para desativar a iluminação.
          </p>
        </div>
      )}
    </div>
  );
}