import {InteractionsPanel} from "@/components/vtt/InteractionsPanel";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Crosshair,
  Eye,
  Layers,
  Map as MapIcon,
  Maximize2,
  Minimize2,
  Swords,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  isGm,
  tableContent,
  tableRules,
  useActiveCombat,
  useTable,
  useTableCharacters,
  useTableMaps,
} from "@/hooks/useTableData";
import { useBattleMapDoc } from "@/hooks/useBattleMapDoc";
import { useAutomationRunner } from "@/hooks/useAutomationRunner";
import { getTableMap, moveMapToken, toggleMapDoor, travelThroughConnection } from "@/lib/server-fns";
import { clamp, gridLabel, mapPixelSize, newId } from "@/lib/vtt";
import { LIGHT_PRESETS, toggledDoor, wallFlags } from "@/lib/vttLight";
import { regionFromPreset } from "@/lib/terrain";
import { defaultConnection } from "@/lib/connections";
import { Button } from "@/components/ui/button";
import { EmptyState, LoadingBlock } from "@/components/common/Primitives";
import VttCanvas from "@/components/vtt/VttCanvas";
import VttTools from "@/components/vtt/VttTools";
import LightingPanel from "@/components/vtt/LightingPanel";
import DoorsPanel from "@/components/vtt/DoorsPanel";
import TerrainPanel from "@/components/vtt/TerrainPanel";
import RegionDialog from "@/components/vtt/RegionDialog";
import ConnectionsPanel from "@/components/vtt/ConnectionsPanel";
import ConnectionDialog from "@/components/vtt/ConnectionDialog";
import TokenDock from "@/components/vtt/TokenDock";
import MapManagerDialog from "@/components/vtt/MapManagerDialog";

export const Route = createFileRoute("/_authed/tables/$tableId/vtt")({
  component: VttPage,
});

function VttPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);
  const { data: combat } = useActiveCombat(tableId);
  const gm = isGm(table, user?.id);
  const { data: maps = [] } = useTableMaps(tableId, gm);

  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [tool, setTool] = useState("select");
  const [style, setStyle] = useState({ color: "#e9c877", width: 3, text: "" });
  const [fogMode, setFogMode] = useState("reveal");
  const [fogShape, setFogShape] = useState("rect");
  const [selectedId, setSelectedId] = useState(null);
  const [playerView, setPlayerView] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 900, height: 560 });
  const [notes, setNotes] = useState("");
  const [fullscreen, setFullscreen] = useState(false);
  const [wallType, setWallType] = useState("solid");
  const [lightPreset, setLightPreset] = useState("torch");
  const [regionType, setRegionType] = useState("difficult");
  const [regionShape, setRegionShape] = useState("rect");
  const [editingRegion, setEditingRegion] = useState(null);
  const [editingConnection, setEditingConnection] = useState(null);
  const stageRef = useRef(null);
  const fittedRef = useRef(null);

  const visibleMaps = useMemo(() => maps.filter((map) => !map.archived), [maps]);
  const activeMap = useMemo(
    () => visibleMaps.find((map) => map.id === table?.active_map_id) || visibleMaps[0] || null,
    [visibleMaps, table?.active_map_id],
  );
  const [previewId,setPreviewId]=useState("")
  const [playerMap,setPlayerMap]=useState("")
  const { data: preview }=useQuery({
    queryKey:["map",tableId,"preview",previewId,activeMap?.id,activeMap?.updated_date],
    queryFn:()=>getTableMap({data:{tableId,mapId:activeMap.id,asPlayer:previewId}}),
    enabled:!!(gm&&previewId&&activeMap&&playerView)
  })
  const { data: safeMap, refetch: refetchSafeMap } = useQuery({
    queryKey: ["map", tableId,playerMap],
    queryFn: () => getTableMap({ data: { tableId,mapId:playerMap } }),
    enabled: !!tableId && !gm,

  });
  const playerDoc = safeMap?.map || null;
  const { doc, apply } = useBattleMapDoc(gm ? activeMap : playerDoc, { readOnly: !gm });
  const fireAutomation = useAutomationRunner(table);

  const addExplored = useCallback(
    (cells) => {
      apply((previous) => {
        const known = new Set(previous.explored || []);
        const merged = [...(previous.explored || [])];
        cells.forEach((key) => {
          if (known.has(key)) return;
          known.add(key);
          merged.push(key);
        });
        if (merged.length === (previous.explored || []).length) return null;
        return { explored: merged.slice(-8000) };
      });
    },
    [apply],
  );

  useEffect(() => {
    const handler = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  useEffect(() => {
    setNotes(doc?.notes || "");
  }, [doc?.id]);

  const fit = useCallback(() => {
    if (!doc) return;
    const world = mapPixelSize(doc);
    const nextZoom = clamp(
      Math.min(canvasSize.width / world.width, canvasSize.height / world.height) * 0.94,
      0.2,
      2.5,
    );
    setView({
      x: world.width / 2 - canvasSize.width / (2 * nextZoom),
      y: world.height / 2 - canvasSize.height / (2 * nextZoom),
      zoom: nextZoom,
    });
  }, [doc, canvasSize]);

  useEffect(() => {
    if (!doc || !canvasSize.width || fittedRef.current === doc.id) return;
    fittedRef.current = doc.id;
    fit();
  }, [doc?.id, canvasSize.width, fit]);

  useEffect(() => {
    const handler = (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const step = 70 / view.zoom;
      if (event.key === "Escape") {
        setSelectedId(null);
        return;
      }
      if (event.key === "+" || event.key === "=") {
        setView((current) => ({ ...current, zoom: clamp(current.zoom * 1.15, 0.2, 4) }));
        return;
      }
      if (event.key === "-") {
        setView((current) => ({ ...current, zoom: clamp(current.zoom / 1.15, 0.2, 4) }));
        return;
      }
      if (event.key.toLowerCase() === "f") {
        fit();
        return;
      }
      if (event.key === "ArrowLeft") setView((current) => ({ ...current, x: current.x - step }));
      if (event.key === "ArrowRight") setView((current) => ({ ...current, x: current.x + step }));
      if (event.key === "ArrowUp") setView((current) => ({ ...current, y: current.y - step }));
      if (event.key === "ArrowDown") setView((current) => ({ ...current, y: current.y + step }));
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [view.zoom, fit]);

  if (isLoading) return <LoadingBlock label="Preparando a mesa virtual…" />;
  if (!table) return null;

  const rules = tableRules(table);
  const resourceKey = rules?.resources?.[0]?.key;
  const enemies = tableContent(table, "enemies");
  const conditions = tableContent(table, "conditions");
  const tokens = doc?.tokens || [];
  const selectedToken = tokens.find((token) => token.id === selectedId) || null;
  const mapList = gm ? visibleMaps : safeMap?.maps || [];
  const activeCharacterId =
    combat?.participants?.[combat.turn_index]?.character_id || combat?.participants?.[0]?.character_id || null;

  const hpFor = (token) => {
    if (token.character_id) {
      const character = characters.find((item) => item.id === token.character_id);
      const pool = character?.resources?.[token.resource_key || resourceKey];
      if (pool) return { current: pool.current ?? 0, max: pool.max ?? 0 };
    }
    return { current: token.hp ?? 0, max: token.hp_max ?? 0 };
  };

  const activate = async (mapId) => {
    await base44.entities.GameTable.update(tableId, { active_map_id: mapId });
    queryClient.invalidateQueries({ queryKey: ["table", tableId] });
  };

  const updateToken = (id, patch) => {
    apply((previous) => ({
      tokens: (previous.tokens || []).map((token) => (token.id === id ? { ...token, ...patch } : token)),
    }));
  };

  const deleteToken = (id) => {
    apply((previous) => ({ tokens: (previous.tokens || []).filter((token) => token.id !== id) }));
    setSelectedId(null);
  };

  const addToken = (token) => {
    apply((previous) => ({ tokens: [...(previous.tokens || []), token] }));
    setSelectedId(token.id);
  };

  const handleTokenMove = async (id, position) => {
    if (!doc?.id) return;
    const result = await moveMapToken({
      data: { tableId, mapId: doc.id, tokenId: id, x: position.x, y: position.y },
    });
    if (!result?.ok) {
      toast.error(result?.error || "Não foi possível mover o token.");
    } else {
      (result.applied || []).forEach((label) => toast.message(label));
      if (result.transported) toast.success(`Token atravessou para ${result.transported.name}.`);
    }
    if (gm) queryClient.invalidateQueries({ queryKey: ["maps", tableId] });
    else await refetchSafeMap();
  };

  const toggleDoor = async (wall) => {
    if (!doc?.id) return;
    if (gm) {
      apply((previous) => ({
        walls: (previous.walls || []).map((item) => (item.id === wall.id ? toggledDoor(item) : item)),
      }));
      return;
    }
    const result = await toggleMapDoor({ data: { tableId, mapId: doc.id, wallId: wall.id } });
    if (!result?.ok) {
      toast.error(result?.error || "Não foi possível abrir a porta.");
      return;
    }
    await refetchSafeMap();
  };

  const adjustHp = async (token, delta) => {
    const pool = hpFor(token);
    const max = Number(pool.max) || 0;
    const next = clamp((Number(pool.current) || 0) + delta, 0, max || 9999);
    if (token.character_id) {
      const character = characters.find((item) => item.id === token.character_id);
      const key = token.resource_key || resourceKey;
      if (!character || !key) return;
      const current = character.resources?.[key] || {};
      await base44.entities.Character.update(character.id, {
        resources: { ...character.resources, [key]: { ...current, current: next } },
      });
      queryClient.invalidateQueries({ queryKey: ["characters"] });
      fireAutomation(delta > 0 ? "heal_received" : "damage_taken", {
        characterId: character.id,
        amount: Math.abs(delta),
      });
      return;
    }
    updateToken(token.id, { hp: next });
  };

  const addShape = (shape) => {
    if (shape.layer === "fog") {
      apply((previous) => ({
        fog_shapes: [...(previous.fog_shapes || []), { ...shape, id: newId("fog"), width: 48 }],
      }));
      return;
    }
    apply((previous) => ({
      drawings: [...(previous.drawings || []), { ...shape, id: newId("draw"), visible: true }],
    }));
  };

  const eraseShape = ({ layer, id }) => {
    if (layer === "wall") {
      apply((previous) => ({ walls: (previous.walls || []).filter((wall) => wall.id !== id) }));
      return;
    }
    if (layer === "fog") {
      apply((previous) => ({ fog_shapes: (previous.fog_shapes || []).filter((shape) => shape.id !== id) }));
      return;
    }
    apply((previous) => ({ drawings: (previous.drawings || []).filter((shape) => shape.id !== id) }));
  };

  const toggleLayer = (key) => {
    apply((previous) => {
      const layers = previous.layers || {};
      return { layers: { ...layers, [key]: layers[key] === false } };
    });
  };

  const toggleFog = () => {
    apply((previous) => ({ fog_enabled: !previous.fog_enabled }));
  };

  const patchVision = (patch) => {
    apply((previous) => ({ vision: { ...(previous.vision || {}), ...patch } }));
  };

  const clearExplored = () => apply({ explored: [] });

  const addWall = (wall) => {
    apply((previous) => ({
      walls: [
        ...(previous.walls || []),
        { ...wall, ...wallFlags(wall.type || "solid"), id: newId("wall") },
      ],
    }));
  };

  const addLight = (position) => {
    const preset = LIGHT_PRESETS.find((item) => item.value === lightPreset) || LIGHT_PRESETS[0];
    apply((previous) => ({
      lights: [
        ...(previous.lights || []),
        {
          id: newId("light"),
          name: preset.label,
          color: preset.color,
          radius: preset.radius,
          x: position.x,
          y: position.y,
          visible: true,
        },
      ],
    }));
  };

  const updateLight = (id, patch) => {
    apply((previous) => ({
      lights: (previous.lights || []).map((light) => (light.id === id ? { ...light, ...patch } : light)),
    }));
  };

  const deleteLight = (id) => {
    apply((previous) => ({ lights: (previous.lights || []).filter((light) => light.id !== id) }));
  };

  const addRegion = (region) => {
    apply((previous) => ({
      regions: [...(previous.regions || []), regionFromPreset({ ...region, id: newId("region") })],
    }));
  };

  const deleteRegion = (id) => {
    apply((previous) => ({ regions: (previous.regions || []).filter((region) => region.id !== id) }));
  };

  const updateRegion = (region) => {
    apply((previous) => ({
      regions: (previous.regions || []).map((item) => (item.id === region.id ? { ...item, ...region } : item)),
    }));
  };

  const startConnection = (point) => {
    setEditingConnection(defaultConnection(point));
    setTool("select");
  };

  const saveConnection = (connection) => {
    apply((previous) => {
      const list = previous.connections || [];
      const exists = connection.id && list.some((item) => item.id === connection.id);
      return {
        connections: exists
          ? list.map((item) => (item.id === connection.id ? { ...item, ...connection } : item))
          : [...list, { ...connection, id: newId("link") }],
      };
    });
  };

  const deleteConnection = (id) => {
    apply((previous) => ({ connections: (previous.connections || []).filter((item) => item.id !== id) }));
  };

  const useConnection = async (connection) => {
    if (!doc?.id) return;
    if (!selectedId) {
      toast.error("Selecione um token primeiro.");
      return;
    }
    if (connection.confirm && !window.confirm("Confirmar viagem?")) return;
    const group=gm&&connection.group&&window.confirm("Levar o grupo na área da conexão?");
    const result = await travelThroughConnection({
      data: { tableId, mapId: doc.id, connectionId: connection.id, tokenId: selectedId, group, confirmed:true },
    });
    if (!result?.ok) {
      toast.error(result?.error || "Não foi possível atravessar a conexão.");
      return;
    }
    toast.success(`${result.tokenName || "Token"} foi para ${result.targetName}.`);
    if (gm) queryClient.invalidateQueries({ queryKey: ["maps", tableId] });
    else await refetchSafeMap();
  };

  const toggleRegionVisible = (id) => {
    apply((previous) => ({
      regions: (previous.regions || []).map((region) =>
        region.id === id ? { ...region, visible: region.visible === false } : region,
      ),
    }));
  };

  const clearWalls = () => apply({ walls: [] });

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else stageRef.current?.requestFullscreen?.();
  };

  const viewCenter = {
    x: view.x + canvasSize.width / (2 * view.zoom),
    y: view.y + canvasSize.height / (2 * view.zoom),
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow flex items-center gap-1.5">
            <Layers className="h-3 w-3" /> mesa virtual
          </p>
          <h2 className="mt-1 font-display text-2xl text-foreground">{doc?.name || "Nenhum mapa"}</h2>
          {doc && (
            <p className="text-xs text-muted-foreground">
              {gridLabel(doc)} · {doc.cols}×{doc.rows} células · 1 célula = {doc.scale_value} {doc.scale_unit}
              {doc.scenario_name ? ` · ${doc.scenario_name}` : ""}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!gm&&mapList.length>1&&<select className="arcane-field w-auto" value={doc?.id} onChange={e=>setPlayerMap(e.target.value)}>{mapList.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>}
          {gm&&playerView&&<select className="arcane-field w-auto" value={previewId} onChange={e=>setPreviewId(e.target.value)}><option value="">Prévia geral</option>{table.member_info?.map(m=><option key={m.user_id} value={m.user_id}>{m.name}</option>)}</select>}
          {gm && visibleMaps.length > 0 && (
            <select
              className="arcane-field h-9 w-auto py-1 text-xs"
              value={activeMap?.id || ""}
              onChange={(event) => activate(event.target.value)}
            >
              {visibleMaps.map((map) => (
                <option key={map.id} value={map.id}>
                  {map.name}
                </option>
              ))}
            </select>
          )}
          {gm && (
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setManagerOpen(true)}>
              <MapIcon className="h-3.5 w-3.5" /> Mapas
            </Button>
          )}
          {gm && (
            <Button
              variant={playerView ? "default" : "outline"}
              size="sm"
              className="gap-1.5"
              onClick={() => setPlayerView((current) => !current)}
            >
              <Eye className="h-3.5 w-3.5" /> {playerView ? "Visão do jogador" : "Ver como jogador"}
            </Button>
          )}
        </div>
      </div>

      {!doc ? (
        <EmptyState
          icon={MapIcon}
          title={gm ? "Nenhum mapa ainda" : "O mestre ainda não preparou um mapa"}
          description={
            gm
              ? "Crie o primeiro mapa, envie a imagem de fundo e configure a grade e a escala de distância."
              : "Assim que o mestre publicar um mapa, ele aparece aqui automaticamente."
          }
          action={
            gm ? (
              <Button className="gap-2" onClick={() => setManagerOpen(true)}>
                <MapIcon className="h-4 w-4" /> Criar mapa
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_310px]">
          <div className="space-y-2">
            <div
              ref={stageRef}
              className={`relative overflow-hidden rounded-2xl border border-border/70 bg-[#0b0912] ${
                fullscreen ? "h-screen w-screen" : "h-[60vh] min-h-[420px]"
              }`}
            >
              <VttCanvas
                map={playerView&&previewId ? preview?.map||{...doc,tokens:[],objects:[],traps:[]} : doc}
                view={view}
                onViewChange={setView}
                tool={tool}
                style={style}
                textValue={style.text}
                userId={user?.id}
                isGm={gm&&!playerView}
                playerView={playerView}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onTokenMove={handleTokenMove}
                onAddShape={addShape}
                onAddWall={addWall}
                onAddLight={addLight}
                onErase={eraseShape}
                onExplored={addExplored}
                wallType={wallType}
                regionType={regionType}
                regionShape={regionShape}
                onAddRegion={addRegion}
                onAddConnection={startConnection}
                hpFor={hpFor}
                activeCharacterId={activeCharacterId}
                onResize={setCanvasSize}
              />

              <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-xl border border-border/70 bg-background/85 p-1 backdrop-blur">
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => setView((current) => ({ ...current, zoom: clamp(current.zoom / 1.2, 0.2, 4) }))}
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="w-10 text-center font-mono text-[10px] text-muted-foreground">
                  {Math.round(view.zoom * 100)}%
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={() => setView((current) => ({ ...current, zoom: clamp(current.zoom * 1.2, 0.2, 4) }))}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={fit} title="Centralizar mapa">
                  <Crosshair className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-7 w-7"
                  onClick={toggleFullscreen}
                  title="Tela cheia"
                >
                  {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                </Button>
              </div>

              {playerView && (
                <span className="absolute right-3 top-3 rounded-full border border-primary/50 bg-background/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-primary">
                  visão do jogador
                </span>
              )}
              {combat?.active && (
                <span className="absolute right-3 bottom-3 flex items-center gap-1.5 rounded-full border border-destructive/40 bg-background/85 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-destructive">
                  <Swords className="h-3 w-3" /> rodada {combat.round}
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Arraste para mover a câmera · roda do mouse para zoom · Shift + arrastar também move · setas movem a
              câmera · F centraliza · Esc limpa a seleção
            </p>
          </div>

          <div className="space-y-3">
            <VttTools
              tool={tool}
              setTool={setTool}
              style={style}
              setStyle={setStyle}
              fogMode={fogMode}
              setFogMode={setFogMode}
              fogShape={fogShape}
              setFogShape={setFogShape}
              layers={doc.layers || {}}
              onToggleLayer={toggleLayer}
              isGm={gm}
              fogEnabled={!!doc.fog_enabled}
              onToggleFog={toggleFog}
            />

            {gm && (
              <LightingPanel
                map={doc}
                wallType={wallType}
                setWallType={setWallType}
                lightPreset={lightPreset}
                setLightPreset={setLightPreset}
                onPatchVision={patchVision}
                onUpdateLight={updateLight}
                onDeleteLight={deleteLight}
                onClearWalls={clearWalls}
                onClearExplored={clearExplored}
              />
            )}

            {gm && (
              <TerrainPanel
                regions={doc.regions || []}
                regionType={regionType}
                setRegionType={setRegionType}
                regionShape={regionShape}
                setRegionShape={setRegionShape}
                drawing={tool === "region"}
                onDraw={() => setTool(tool === "region" ? "select" : "region")}
                onToggleVisible={toggleRegionVisible}
                onDelete={deleteRegion}
                onEdit={setEditingRegion}
              />
            )}

            <ConnectionsPanel
              connections={doc.connections || []}
              maps={mapList}
              isGm={gm}
              selectedToken={selectedToken}
              onCreate={() => setTool("connection")}
              onUse={useConnection}
              onEdit={setEditingConnection}
              onDelete={deleteConnection}
            />

            <InteractionsPanel userId={user.id} onSelect={setSelectedId} key={doc.id} doc={doc} gm={gm} table={table} token={selectedToken} apply={apply} refresh={()=>gm?queryClient.invalidateQueries({queryKey:["maps",tableId]}):refetchSafeMap()}/>
            <DoorsPanel walls={doc.walls || []} onToggle={toggleDoor} />

            <TokenDock
              map={doc}
              tokens={tokens}
              selectedId={selectedId}
              onSelect={setSelectedId}
              characters={characters.filter((character) => !character.archived)}
              enemies={enemies}
              conditions={conditions}
              isGm={gm}
              userId={user?.id}
              resourceKey={resourceKey}
              hpFor={hpFor}
              viewCenter={viewCenter}
              onAdd={addToken}
              onUpdate={updateToken}
              onDelete={deleteToken}
              onAdjustHp={adjustHp}
            />

            {gm && (
              <div className="panel space-y-2 p-4">
                <p className="eyebrow">anotações do mestre</p>
                <textarea
                  className="arcane-field min-h-[90px] resize-y text-xs"
                  value={notes}
                  onChange={(event) => {
                    setNotes(event.target.value);
                    apply({ notes: event.target.value });
                  }}
                  placeholder="Segredos, emboscadas, pistas escondidas…"
                />
                <p className="text-[10px] text-muted-foreground">
                  Não é exibido na visão dos jogadores.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConnectionDialog
        connection={editingConnection}
        maps={mapList}
        currentMapId={doc?.id}
        open={!!editingConnection}
        onOpenChange={(open) => {
          if (!open) setEditingConnection(null);
        }}
        onSave={saveConnection}
      />

      <RegionDialog
        region={editingRegion}
        open={!!editingRegion}
        onOpenChange={(open) => {
          if (!open) setEditingRegion(null);
        }}
        onSave={updateRegion}
      />

      <MapManagerDialog
        open={managerOpen}
        onOpenChange={setManagerOpen}
        table={table}
        maps={maps}
        activeId={activeMap?.id}
        onActivate={activate}
      />
    </div>
  );
}