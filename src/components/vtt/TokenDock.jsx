import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Eye, EyeOff, Lock, RotateCw, Trash2, Unlock, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TOKEN_KINDS, TOKEN_COLORS, newId, snapPoint } from "@/lib/vtt";
import { VISION_TYPES } from "@/lib/vttLight";

function TokenEditor({ token, isGm, userId, conditions, hp, onUpdate, onDelete, onAdjustHp, character }) {
  const [name, setName] = useState(token.name || "");
  const [conditionName, setConditionName] = useState("");
  const canEdit = isGm || token.owner_id === userId;

  const commitName = () => {
    const value = name.trim();
    if (value && value !== token.name) onUpdate({ name: value });
  };

  const addCondition = (value) => {
    if (!value) return;
    const list = token.conditions || [];
    if (list.some((item) => item.name === value)) return;
    onUpdate({ conditions: [...list, { id: newId("cond"), name: value }] });
    setConditionName("");
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: TOKEN_COLORS[token.kind] || TOKEN_COLORS.npc }}
        />
        <input
          className="arcane-field text-xs"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          disabled={!canEdit}
        />
      </div>

      <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
        {TOKEN_KINDS.find((kind) => kind.value === token.kind)?.label || "Token"}
        {token.owner_id === userId ? " · seu" : ""}
      </p>

      {hp && Number(hp.max) > 0 && (
        <div className="flex items-center justify-between rounded-lg border border-border/70 px-2 py-1.5">
          <span className="text-[11px] text-muted-foreground">Vida</span>
          <div className="flex items-center gap-1.5">
            <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => onAdjustHp(-1)} disabled={!canEdit}>
              −
            </Button>
            <span className="font-mono text-xs text-foreground">
              {hp.current ?? 0}/{hp.max}
            </span>
            <Button size="icon" variant="outline" className="h-6 w-6" onClick={() => onAdjustHp(1)} disabled={!canEdit}>
              +
            </Button>
          </div>
        </div>
      )}

      <div>
        <p className="eyebrow">tamanho</p>
        <div className="mt-1.5 flex gap-1">
          {[1, 2, 3, 4].map((value) => (
            <button
              key={value}
              type="button"
              disabled={!canEdit}
              onClick={() => onUpdate({ size: value })}
              className={`flex-1 rounded-lg border px-1 py-1 text-[11px] ${
                (token.size || 1) === value
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground"
              }`}
            >
              {value}×
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between rounded-lg border border-border/70 px-2 py-1.5">
        <span className="text-[11px] text-muted-foreground">Rotação</span>
        <div className="flex items-center gap-1">
          <span className="font-mono text-[11px] text-foreground">{token.rotation || 0}°</span>
          <Button
            size="icon"
            variant="outline"
            className="h-6 w-6"
            disabled={!canEdit}
            onClick={() => onUpdate({ rotation: ((token.rotation || 0) + 45) % 360 })}
          >
            <RotateCw className="h-3 w-3" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="space-y-1">
          <span className="block text-[10px] text-muted-foreground">Visão (células)</span>
          <input
            type="number"
            min="0"
            max="60"
            className="arcane-field h-7 py-0 text-[11px]"
            value={token.vision_range ?? ""}
            onChange={(event) => onUpdate({ vision_range: Number(event.target.value) || 0 })}
            placeholder="padrão"
            disabled={!canEdit}
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted-foreground">Tipo de visão</span>
          <select
            className="arcane-field h-7 py-0 text-[11px]"
            value={token.vision_type || ""}
            onChange={(event) => onUpdate({ vision_type: event.target.value })}
            disabled={!canEdit}
          >
            <option value="">padrão do mapa</option>
            {VISION_TYPES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div>
        <p className="eyebrow">condições</p>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {(token.conditions || []).map((condition) => (
            <span
              key={condition.id}
              className="inline-flex items-center gap-1 rounded-full border border-yellow-500/40 px-2 py-0.5 text-[10px] text-yellow-500"
            >
              {condition.name}
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({ conditions: (token.conditions || []).filter((item) => item.id !== condition.id) })
                  }
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </span>
          ))}
          {canEdit && (
            <select
              className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] text-muted-foreground"
              value={conditionName}
              onChange={(event) => addCondition(event.target.value)}
            >
              <option value="">+ condição</option>
              {conditions.map((condition) => (
                <option key={condition.name} value={condition.name}>
                  {condition.name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {isGm && (
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1.5 text-[11px]"
            onClick={() => onUpdate({ visible: token.visible === false })}
          >
            {token.visible === false ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            {token.visible === false ? "Mostrar" : "Ocultar"}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="flex-1 gap-1.5 text-[11px]"
            onClick={() => onUpdate({ locked: !token.locked })}
          >
            {token.locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
            {token.locked ? "Liberar" : "Travar"}
          </Button>
        </div>
      )}

      {character && (
        <Button asChild size="sm" variant="outline" className="w-full text-[11px]">
          <Link to="/characters/$characterId" params={{ characterId: character.id }}>
            Abrir ficha de {character.name}
          </Link>
        </Button>
      )}

      {canEdit && (
        <Button
          size="sm"
          variant="ghost"
          className="w-full gap-1.5 text-[11px] text-muted-foreground hover:text-destructive"
          onClick={onDelete}
        >
          <Trash2 className="h-3.5 w-3.5" /> Remover token
        </Button>
      )}
    </div>
  );
}

export default function TokenDock({
  map,
  tokens,
  selectedId,
  onSelect,
  characters,
  enemies,
  conditions,
  isGm,
  userId,
  resourceKey,
  hpFor,
  onAdd,
  onUpdate,
  onDelete,
  onAdjustHp,
  viewCenter,
}) {
  const [freeName, setFreeName] = useState("");
  const selected = tokens.find((token) => token.id === selectedId) || null;
  const character = selected?.character_id
    ? characters.find((item) => item.id === selected.character_id)
    : null;

  const place = () => snapPoint(map, viewCenter || { x: 100, y: 100 });
  const addableCharacters = isGm ? characters : characters.filter((item) => item.created_by_id === userId);

  const addCharacter = (item) => {
    const position = place();
    onAdd({
      id: newId("tok"),
      name: item.name,
      kind: "character",
      image_url: item.image_url || "",
      character_id: item.id,
      owner_id: item.created_by_id,
      x: position.x,
      y: position.y,
      size: 1,
      rotation: 0,
      visible: true,
      locked: false,
      conditions: item.conditions || [],
    });
  };

  const addEnemy = (item) => {
    const position = place();
    onAdd({
      id: newId("tok"),
      name: item.name,
      kind: "enemy",
      image_url: item.image_url || "",
      x: position.x,
      y: position.y,
      size: item.size || 1,
      rotation: 0,
      visible: true,
      locked: false,
      hp: item.hp || 10,
      hp_max: item.hp || 10,
      conditions: [],
    });
  };

  const addFree = () => {
    const name = freeName.trim();
    if (!name) return;
    const position = place();
    onAdd({
      id: newId("tok"),
      name,
      kind: "npc",
      x: position.x,
      y: position.y,
      size: 1,
      rotation: 0,
      visible: true,
      locked: false,
      owner_id: userId,
      conditions: [],
    });
    setFreeName("");
  };

  return (
    <div className="panel space-y-4 p-4">
      {selected ? (
        <>
          <div className="flex items-center justify-between">
            <p className="eyebrow">token selecionado</p>
            <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => onSelect(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <TokenEditor
            token={selected}
            isGm={isGm}
            userId={userId}
            conditions={conditions}
            hp={hpFor(selected)}
            character={character}
            onUpdate={(patch) => onUpdate(selected.id, patch)}
            onDelete={() => onDelete(selected.id)}
            onAdjustHp={(delta) => onAdjustHp(selected, delta)}
          />
        </>
      ) : (
        <>
          <p className="eyebrow">adicionar token</p>
          <div className="space-y-1.5">
            {addableCharacters.length === 0 && (
              <p className="text-xs text-muted-foreground">Nenhuma ficha sua na mesa ainda.</p>
            )}
            {addableCharacters.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addCharacter(item)}
                className="flex w-full items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
              >
                <span className="truncate">{item.name}</span>
                <UserPlus className="h-3.5 w-3.5 shrink-0" />
              </button>
            ))}
          </div>

          {isGm && enemies.length > 0 && (
            <div>
              <p className="eyebrow">inimigos do bestiário</p>
              <div className="mt-1.5 space-y-1.5">
                {enemies.slice(0, 12).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addEnemy(item)}
                    className="flex w-full items-center justify-between rounded-lg border border-border px-2.5 py-1.5 text-left text-xs text-muted-foreground transition-colors hover:border-destructive/40 hover:text-foreground"
                  >
                    <span className="truncate">{item.name}</span>
                    <span className="font-mono text-[10px]">{item.hp}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="eyebrow">token livre</p>
            <div className="mt-1.5 flex gap-1.5">
              <input
                className="arcane-field text-xs"
                value={freeName}
                onChange={(event) => setFreeName(event.target.value)}
                placeholder="Nome do NPC ou objeto"
                onKeyDown={(event) => {
                  if (event.key === "Enter") addFree();
                }}
              />
              <Button size="icon" variant="outline" onClick={addFree} disabled={!freeName.trim()}>
                +
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}