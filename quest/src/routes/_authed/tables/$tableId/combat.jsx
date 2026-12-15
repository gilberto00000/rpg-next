import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Heart, Plus, Skull, Swords, Trash2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isGm, memberIdsOf, tableContent, tableRules, useActiveCombat, useTable, useTableCharacters } from "@/hooks/useTableData";
import { buildContext, evaluateFormula, rollDice } from "@/lib/rulesEngine";
import { useAutomationRunner } from "@/hooks/useAutomationRunner";
import { LoadingBlock } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/tables/$tableId/combat")({
  component: CombatPage,
});

function firstResourceKey(rules) {
  return rules?.resources?.[0]?.key;
}

function CombatPage() {
  const { tableId } = Route.useParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { data: table, isLoading } = useTable(tableId);
  const { data: combat } = useActiveCombat(tableId);
  const { data: characters = [] } = useTableCharacters(tableId);
  const [selection, setSelection] = useState([]);
  const [name, setName] = useState("Encontro");
  const [damageDraft, setDamageDraft] = useState({});
  const fireAutomation = useAutomationRunner(table);

  useEffect(() => {
    const unsubscribe = base44.entities.Combat.subscribe(() => {
      queryClient.invalidateQueries({ queryKey: ["combat", tableId] });
    });
    return unsubscribe;
  }, [queryClient, tableId]);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["combat", tableId] });
    queryClient.invalidateQueries({ queryKey: ["characters"] });
  };

  const save = useMutation({
    mutationFn: (patch) => base44.entities.Combat.update(combat.id, patch),
    onSuccess: refresh,
  });

  const createCombat = useMutation({
    mutationFn: (participants) =>
      base44.entities.Combat.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: memberIdsOf(table),
        name: name.trim() || "Encontro",
        active: true,
        round: 1,
        turn_index: 0,
        participants,
        log: [{ at: new Date().toISOString(), text: "Combate iniciado." }],
        current_scenario: table.current_scenario || "",
      }),
    onSuccess: () => {
      refresh();
      setSelection([]);
      toast.success("Combate iniciado.");
      fireAutomation("combat_start", {});
    },
  });

  if (isLoading || !table) return <LoadingBlock />;

  const rules = tableRules(table);
  const gm = isGm(table, user?.id);
  const approved = characters.filter((character) => character.status === "approved" && !character.archived);
  const enemies = tableContent(table, "enemies");
  const resourceKey = firstResourceKey(rules);
  const context = buildContext(rules, {}, 1);

  const toggle = (key) => setSelection((current) => (current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]));

  const buildParticipants = () => {
    const list = [];
    approved.forEach((character) => {
      if (!selection.includes(`char-${character.id}`)) return;
      const pool = character.resources?.[resourceKey] || { current: 10, max: 10 };
      list.push({
        id: `char-${character.id}`,
        character_id: character.id,
        name: character.name,
        type: "player",
        initiative: 0,
        hp: pool.current,
        hp_max: pool.max,
        defense: character.defense || 10,
        conditions: character.conditions || [],
        resource_key: resourceKey,
      });
    });
    enemies.forEach((enemy) => {
      if (!selection.includes(`enemy-${enemy.id}`)) return;
      list.push({
        id: `enemy-${enemy.id}`,
        name: enemy.name,
        type: "enemy",
        initiative: 0,
        hp: enemy.hp,
        hp_max: enemy.hp,
        defense: enemy.defense,
        conditions: [],
      });
    });
    return list;
  };

  const rollInitiative = () => {
    const participants = (combat.participants || []).map((participant) => {
      const character = characters.find((item) => item.id === participant.character_id);
      const charContext = buildContext(rules, character?.attributes || {}, character?.level || 1);
      const modifier = evaluateFormula(rules.formulas?.initiative, charContext, 0);
      const roll = rollDice(rules.dice?.test || "1d20");
      return { ...participant, initiative: roll.total + Math.round(modifier) };
    });
    participants.sort((a, b) => b.initiative - a.initiative);
    save.mutate({ participants, turn_index: 0, log: [...(combat.log || []), { at: new Date().toISOString(), text: "Iniciativa rolada." }] });
  };

  const patchParticipant = (participantId, patch, logText) => {
    const participants = (combat.participants || []).map((participant) =>
      participant.id === participantId ? { ...participant, ...patch } : participant,
    );
    const log = logText ? [...(combat.log || []), { at: new Date().toISOString(), text: logText }] : combat.log;
    save.mutate({ participants, log });

    const target = participants.find((participant) => participant.id === participantId);
    if (target?.character_id && patch.hp !== undefined) {
      const character = characters.find((item) => item.id === target.character_id);
      const pool = character?.resources?.[target.resource_key || resourceKey];
      if (character && pool) {
        return base44.entities.Character.update(character.id, {
          resources: { ...character.resources, [target.resource_key || resourceKey]: { ...pool, current: Math.max(0, patch.hp) } },
        }).then(refresh);
      }
    }
    return Promise.resolve();
  };

  const applyDamage = async (participant, amount) => {
    const delta = Number(amount);
    if (!delta) return;
    const next = Math.max(0, Math.min(participant.hp_max, participant.hp - delta));
    await patchParticipant(
      participant.id,
      { hp: next },
      `${participant.name} ${delta > 0 ? `sofreu ${delta} de dano` : `recuperou ${Math.abs(delta)}`} (${next}/${participant.hp_max}).`,
    );
    fireAutomation(delta > 0 ? "damage_taken" : "heal_received", {
      characterId: participant.character_id,
      amount: Math.abs(delta),
    });
    setDamageDraft({ ...damageDraft, [participant.id]: "" });
  };

  const nextTurn = (direction) => {
    const list = combat.participants || [];
    if (list.length === 0) return;
    let index = combat.turn_index + direction;
    let round = combat.round;
    let participants = list;
    if (index >= list.length) {
      index = 0;
      round += 1;
      participants = list.map((participant) => ({
        ...participant,
        conditions: (participant.conditions || [])
          .map((condition) => ({ ...condition, remaining: (condition.remaining ?? 1) - 1 }))
          .filter((condition) => (condition.remaining ?? 1) > 0),
      }));
    }
    if (index < 0) {
      index = list.length - 1;
      round = Math.max(1, round - 1);
    }
    fireAutomation("turn_end", { characterId: list[combat.turn_index]?.character_id });
    if (round !== combat.round) fireAutomation("round_start", {});
    save.mutate({
      turn_index: index,
      round,
      participants,
      log: [...(combat.log || []), { at: new Date().toISOString(), text: `Turno de ${participants[index]?.name} · rodada ${round}.` }],
    });
  };

  const endCombat = () => {
    save.mutate({ active: false, log: [...(combat.log || []), { at: new Date().toISOString(), text: "Combate encerrado." }] });
    toast.success("Combate encerrado.");
    fireAutomation("combat_end", {});
  };

  if (!combat) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="panel p-5">
          <p className="eyebrow">preparar encontro</p>
          <input
            className="arcane-field mt-3"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Nome do combate"
          />
          <div className="mt-4 space-y-4">
            <div>
              <p className="eyebrow mb-2">personagens</p>
              {approved.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma ficha aprovada.</p>}
              <div className="grid gap-1.5 sm:grid-cols-2">
                {approved.map((character) => (
                  <button
                    key={character.id}
                    type="button"
                    onClick={() => toggle(`char-${character.id}`)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      selection.includes(`char-${character.id}`) ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"
                    }`}
                  >
                    {character.name}
                    <span className="font-mono text-[10px]">{character.resources?.[resourceKey]?.current ?? 0}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="eyebrow mb-2">inimigos e NPCs</p>
              {enemies.length === 0 && <p className="text-sm text-muted-foreground">Cadastre inimigos no bestiário.</p>}
              <div className="grid gap-1.5 sm:grid-cols-2">
                {enemies.map((enemy) => (
                  <button
                    key={enemy.id}
                    type="button"
                    onClick={() => toggle(`enemy-${enemy.id}`)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                      selection.includes(`enemy-${enemy.id}`) ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground"
                    }`}
                  >
                    {enemy.name}
                    <span className="font-mono text-[10px]">{enemy.hp}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <Button
            className="mt-4 w-full gap-2"
            disabled={!gm || selection.length === 0 || createCombat.isPending}
            onClick={() => createCombat.mutate(buildParticipants())}
          >
            <Swords className="h-4 w-4" /> Iniciar combate
          </Button>
          {!gm && <p className="mt-2 text-[11px] text-muted-foreground">Apenas o mestre inicia combates.</p>}
        </section>

        <aside className="panel p-5">
          <p className="eyebrow">como funciona</p>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>1. Escolha quem entra no encontro.</li>
            <li>2. Role a iniciativa para ordenar os turnos.</li>
            <li>3. Aplique dano, cura e condições a cada turno.</li>
            <li>4. Condições com duração são atualizadas ao fim da rodada.</li>
          </ul>
        </aside>
      </div>
    );
  }

  const participants = combat.participants || [];
  const current = participants[combat.turn_index];

  return (
    <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
      <section className="space-y-4">
        <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="eyebrow">rodada {combat.round}</p>
            <p className="font-display text-2xl text-foreground">{combat.name}</p>
            <p className="text-xs text-muted-foreground">
              Turno de <span className="text-foreground">{current?.name || "—"}</span>
            </p>
          </div>
          {gm && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={rollInitiative}>
                rolar iniciativa
              </Button>
              <Button variant="outline" size="icon" onClick={() => nextTurn(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button size="icon" onClick={() => nextTurn(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <Button variant="destructive" size="sm" onClick={endCombat}>
                encerrar
              </Button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          {participants.map((participant, index) => {
            const active = index === combat.turn_index;
            const ratio = Math.max(0, Math.min(1, participant.hp / Math.max(1, participant.hp_max)));
            return (
              <div
                key={participant.id}
                className={`panel p-4 transition-colors ${active ? "border-primary/60 bg-primary/5" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {participant.type === "enemy" ? (
                      <Skull className="h-4 w-4 text-destructive/80" />
                    ) : (
                      <Heart className="h-4 w-4 text-emerald-500/80" />
                    )}
                    <span className="text-sm text-foreground">{participant.name}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">inic. {participant.initiative}</span>
                  </div>
                  <span className="font-mono text-xs text-foreground">
                    {participant.hp}/{participant.hp_max}
                  </span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border/60">
                  <div
                    className={`h-full rounded-full ${ratio < 0.3 ? "bg-destructive" : "bg-emerald-500/80"}`}
                    style={{ width: `${ratio * 100}%` }}
                  />
                </div>
                {(participant.conditions || []).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {participant.conditions.map((condition) => (
                      <span key={condition.id} className="rounded-full border border-yellow-500/40 px-2 py-0.5 text-[10px] text-yellow-500">
                        {condition.name} · {condition.remaining ?? condition.duration}
                      </span>
                    ))}
                  </div>
                )}
                {gm && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <input
                      type="number"
                      placeholder="dano"
                      className="arcane-field h-7 w-20 py-0 text-xs"
                      value={damageDraft[participant.id] ?? ""}
                      onChange={(event) => setDamageDraft({ ...damageDraft, [participant.id]: event.target.value })}
                    />
                    <Button size="sm" variant="outline" className="h-7 px-2 text-[11px]" onClick={() => applyDamage(participant, damageDraft[participant.id])}>
                      aplicar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 px-2 text-[11px]"
                      onClick={() => applyDamage(participant, -(damageDraft[participant.id] || 5))}
                    >
                      curar
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => {
                        const next = participants.filter((entry) => entry.id !== participant.id);
                        save.mutate({ participants: next, turn_index: Math.min(combat.turn_index, Math.max(0, next.length - 1)) });
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <aside className="space-y-4">
        {gm && (
          <div className="panel p-5">
            <p className="eyebrow">adicionar inimigo</p>
            <div className="mt-3 space-y-1.5">
              {enemies.map((enemy) => (
                <Button
                  key={enemy.id}
                  variant="outline"
                  size="sm"
                  className="w-full justify-between"
                  onClick={() => {
                    const participant = {
                      id: `enemy-${enemy.id}-${Date.now()}`,
                      name: enemy.name,
                      type: "enemy",
                      initiative: 0,
                      hp: enemy.hp,
                      hp_max: enemy.hp,
                      defense: enemy.defense,
                      conditions: [],
                    };
                    save.mutate({
                      participants: [...participants, participant],
                      log: [...(combat.log || []), { at: new Date().toISOString(), text: `${enemy.name} entrou no combate.` }],
                    });
                  }}
                >
                  {enemy.name} <Plus className="h-3.5 w-3.5" />
                </Button>
              ))}
            </div>
          </div>
        )}

        <div className="panel p-5">
          <p className="eyebrow">histórico de ações</p>
          <div className="mt-3 max-h-[360px] space-y-2 overflow-y-auto pr-1">
            {[...(combat.log || [])].reverse().map((entry, index) => (
              <div key={`${entry.at}-${index}`} className="text-xs text-muted-foreground">
                <span className="font-mono text-[10px] text-primary/70">
                  {new Date(entry.at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                </span>{" "}
                {entry.text}
              </div>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}