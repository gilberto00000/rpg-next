import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { systemByKey } from "@/lib/systemSeed";
import { isDoor, rayHit, toggledDoor } from "@/lib/vttLight";
import { regionContains, regionsCrossed, rollFormula } from "@/lib/terrain";
import { connectionContains } from "@/lib/connections";
import {
  MAX_AUTOMATIONS_PER_EVENT,
  TRIGGERS,
  applyEffect,
  buildContext,
  conditionsPass,
  planActions,
} from "@/lib/automationEngine";

function asArray(page) {
  return Array.isArray(page) ? page : page?.items || [];
}

async function loadMembership(admin, tableId, userId) {
  const table = await admin.entities.GameTable.get(tableId).catch(() => null);
  if (!table) return { table: null, isMember: false, isGm: false };
  const isGm = table.created_by_id === userId;
  const isMember = isGm || (table.members || []).includes(userId);
  return { table, isMember, isGm };
}

/** Remove dos dados enviados ao jogador tudo o que o mestre mantém em segredo. */
function sanitizeMap(map) {
  return {
    ...map,
    tokens: (map.tokens || []).filter((token) => token.visible !== false),
    walls: (map.walls || []).filter((wall) => wall.type !== "secret" && wall.visible !== false),
    lights: (map.lights || []).filter((light) => light.visible !== false),
    drawings: (map.drawings || []).filter((shape) => shape.visible !== false),
    regions: (map.regions || []).filter((region) => region.visible !== false && region.secret !== true),
    connections: (map.connections || []).filter((link) => link.visible !== false && link.secret !== true),
    notes: "",
    sanitized: true,
  };
}

/** Move um token para o mapa de destino de uma conexão, sem duplicá-lo. */
async function transferToken(admin, { table, connection, token }) {
  const target = await admin.entities.BattleMap.get(connection.target_map_id).catch(() => null);
  if (!target || target.table_id !== table.id) return { ok: false, error: "mapa de destino inválido" };

  const cell = Number(target.cell_size) || 64;
  const cols = Number(target.cols) || 24;
  const rows = Number(target.rows) || 16;
  const col = Math.max(0, Math.min(cols - 1, Number(connection.target_col) || 0));
  const row = Math.max(0, Math.min(rows - 1, Number(connection.target_row) || 0));

  const tokens = (target.tokens || []).filter((item) => item.id !== token.id);
  tokens.push({ ...token, x: (col + 0.5) * cell, y: (row + 0.5) * cell });
  await admin.entities.BattleMap.update(target.id, { tokens });
  return { ok: true, targetMapId: target.id, targetName: target.name };
}

/**
 * Mapa ativo da mesa para o usuário atual. O mestre recebe o registro completo;
 * jogadores recebem uma versão filtrada — tokens, paredes, luzes e desenhos
 * ocultos não saem do servidor.
 */
export const getTableMap = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tableId: z.string().min(1), mapId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const { table, isMember, isGm } = await loadMembership(admin, data.tableId, context.user.id);
    if (!isMember) return { map: null, maps: [] };

    const maps = asArray(
      await admin.entities.BattleMap.filter(
        { table_id: table.id, archived: false },
        { sort: "created_date", limit: 60 },
      ),
    );
    const active = maps.find((item) => item.id === data.mapId) || maps.find((item) => item.id === table.active_map_id) || maps[0] || null;
    const summaries = maps.map((item) => ({
      id: item.id,
      name: item.name,
      grid_type: item.grid_type,
      cols: item.cols,
      rows: item.rows,
      scale_value: item.scale_value,
      scale_unit: item.scale_unit,
      scenario_name: item.scenario_name,
      archived: item.archived,
    }));

    if (!active) return { map: null, maps: summaries };
    return { map: isGm ? active : sanitizeMap(active), maps: summaries };
  });

/** Movimentação de token validada no servidor (permissão, limites e bloqueio). */
export const moveMapToken = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tableId: z.string().min(1),
      mapId: z.string().min(1),
      tokenId: z.string().min(1),
      x: z.number(),
      y: z.number(),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const { table, isMember, isGm } = await loadMembership(admin, data.tableId, context.user.id);
    if (!isMember) return { ok: false, error: "sem acesso à mesa" };

    const map = await admin.entities.BattleMap.get(data.mapId).catch(() => null);
    if (!map || map.table_id !== table.id) return { ok: false, error: "mapa inválido" };

    const tokens = map.tokens || [];
    const token = tokens.find((item) => item.id === data.tokenId);
    if (!token) return { ok: false, error: "token não encontrado" };

    if (!isGm) {
      if (token.owner_id !== context.user.id) return { ok: false, error: "token de outro participante" };
      if (map.player_move === false) return { ok: false, error: "movimento desativado" };
      if (token.locked) return { ok: false, error: "token travado" };
    }

    const cell = Number(map.cell_size) || 64;
    const width = (Number(map.cols) || 24) * cell;
    const height = (Number(map.rows) || 16) * cell;
    const x = Math.max(0, Math.min(width, data.x));
    const y = Math.max(0, Math.min(height, data.y));

    const from = { x: Number(token.x) || 0, y: Number(token.y) || 0 };
    const delta = { x: x - from.x, y: y - from.y };

    // Paredes e portas fechadas bloqueiam o trajeto; o mestre pode ignorar.
    if (!isGm && Math.hypot(delta.x, delta.y) > 1) {
      const blocking = (map.walls || []).filter((wall) => wall.blocks_movement !== false && wall.open !== true);
      const blocked = blocking.some(
        (wall) => rayHit(from, delta, { x: wall.x1, y: wall.y1 }, { x: wall.x2, y: wall.y2 }) !== null,
      );
      if (blocked) return { ok: false, error: "O caminho está bloqueado por uma parede ou porta fechada." };
    }

    const crossed = regionsCrossed(map.regions || [], from, { x, y });
    // Só dispara ao entrar ou atravessar: permanecer dentro não reaplica o efeito.
    const entered = crossed.filter((region) => !regionContains(region, from));
    const multiplier = crossed.reduce((max, region) => Math.max(max, Number(region.multiplier) || 1), 1);

    // Conexões automáticas: dispara ao entrar na área, nunca ao já estar nela.
    const autoLink = (map.connections || []).find(
      (link) =>
        link.target_map_id &&
        link.auto !== false &&
        (isGm || link.player_usable !== false) &&
        connectionContains(link, { x, y }, cell) &&
        !connectionContains(link, from, cell),
    );

    const draftTokens = tokens.map((item) => (item.id === token.id ? { ...item, x, y } : item));
    const draft = draftTokens.find((item) => item.id === token.id);
    const character = token.character_id
      ? await admin.entities.Character.get(token.character_id).catch(() => null)
      : null;
    const rules = table.rules?.resources?.length ? table.rules : systemByKey(table.genre)?.rules;
    const resourceKey = rules?.resources?.[0]?.key;
    const applied = [];
    const newConditions = [];

    entered.forEach((region) => {
      const damage = rollFormula(region.damage);
      const heal = rollFormula(region.heal);
      if (!damage && !heal && !region.condition) return;
      const label = region.name || "Região";
      const labels = [];

      if (character && resourceKey) {
        const pool = character.resources?.[resourceKey] || { current: 0, max: 0 };
        const max = Number(pool.max) || 0;
        const current = Number(pool.current) || 0;
        const next = Math.max(0, Math.min(max || current + heal, current - damage + heal));
        character.resources = { ...(character.resources || {}), [resourceKey]: { ...pool, current: next } };
      } else if (draft) {
        const max = Number(draft.hp_max) || 0;
        const current = Number(draft.hp) || 0;
        draft.hp = Math.max(0, Math.min(max || current + heal, current - damage + heal));
      }

      if (damage) labels.push(`${damage} de dano`);
      if (heal) labels.push(`${heal} de cura`);
      if (region.condition) {
        newConditions.push(region.condition);
        labels.push(region.condition);
      }
      applied.push({ region: label, labels });
    });

    await admin.entities.BattleMap.update(map.id, {
      tokens: autoLink ? draftTokens.filter((item) => item.id !== token.id) : draftTokens,
    });

    if (character && applied.length > 0) {
      const conditions = [...(character.conditions || [])];
      newConditions.forEach((name) => {
        if (!conditions.some((item) => item.name === name)) conditions.push({ name, source: "Terreno" });
      });
      await admin.entities.Character.update(character.id, { resources: character.resources, conditions });
    }

    if (applied.length > 0) {
      await admin.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: [table.created_by_id, ...(table.members || [])],
        title: `Terreno: ${applied[0].region}`,
        body: applied.map((item) => `${item.region} — ${item.labels.join(", ")}`).join("\n"),
        kind: "event",
        visibility: "players",
        author_name: "Terreno",
        occurred_at: new Date().toISOString(),
      }).catch(() => null);
    }

    let transported = null;
    if (autoLink) {
      const travel = await transferToken(admin, { table, connection: autoLink, token });
      if (!travel.ok) return { ok: false, error: travel.error };
      transported = { mapId: travel.targetMapId, name: travel.targetName };
      await admin.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: [table.created_by_id, ...(table.members || [])],
        title: `${token.name || "Token"} atravessou ${autoLink.name || "a conexão"}`,
        body: `Destino: ${travel.targetName}`,
        kind: "event",
        visibility: "players",
        author_name: "Conexão",
        occurred_at: new Date().toISOString(),
      }).catch(() => null);
    }

    return {
      ok: true,
      applied: applied.map((item) => `${item.region}: ${item.labels.join(", ")}`),
      transported,
      cost: (Math.hypot(delta.x, delta.y) / cell) * multiplier,
    };
  });

/** Atravessa uma conexão manualmente (portal, escada, saída) com validação no servidor. */
export const travelThroughConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tableId: z.string().min(1),
      mapId: z.string().min(1),
      connectionId: z.string().min(1),
      tokenId: z.string().min(1),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const { table, isMember, isGm } = await loadMembership(admin, data.tableId, context.user.id);
    if (!isMember) return { ok: false, error: "sem acesso à mesa" };

    const map = await admin.entities.BattleMap.get(data.mapId).catch(() => null);
    if (!map || map.table_id !== table.id) return { ok: false, error: "mapa inválido" };

    const connection = (map.connections || []).find((item) => item.id === data.connectionId);
    if (!connection) return { ok: false, error: "conexão não encontrada" };
    if (!connection.target_map_id) return { ok: false, error: "conexão sem mapa de destino" };

    const tokens = map.tokens || [];
    const token = tokens.find((item) => item.id === data.tokenId);
    if (!token) return { ok: false, error: "token não encontrado" };

    if (!isGm) {
      if (token.owner_id !== context.user.id) return { ok: false, error: "token de outro participante" };
      if (connection.player_usable === false) return { ok: false, error: "conexão sem permissão de uso" };
      const cell = Number(map.cell_size) || 64;
      if (!connectionContains(connection, token, cell)) return { ok: false, error: "o token não está sobre a conexão" };
    }

    const travel = await transferToken(admin, { table, connection, token });
    if (!travel.ok) return travel;

    await admin.entities.BattleMap.update(map.id, {
      tokens: tokens.filter((item) => item.id !== token.id),
    });

    await admin.entities.JournalEntry.create({
      table_id: table.id,
      gm_id: table.created_by_id,
      member_ids: [table.created_by_id, ...(table.members || [])],
      title: `${token.name || "Token"} atravessou ${connection.name || "a conexão"}`,
      body: `Destino: ${travel.targetName}`,
      kind: "event",
      visibility: "players",
      author_name: "Conexão",
      occurred_at: new Date().toISOString(),
    }).catch(() => null);

    return { ok: true, targetMapId: travel.targetMapId, targetName: travel.targetName, tokenName: token.name };
  });

/** Abre ou fecha uma porta, validando permissão e distância do token do jogador. */
export const toggleMapDoor = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ tableId: z.string().min(1), mapId: z.string().min(1), wallId: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const { table, isMember, isGm } = await loadMembership(admin, data.tableId, context.user.id);
    if (!isMember) return { ok: false, error: "sem acesso à mesa" };

    const map = await admin.entities.BattleMap.get(data.mapId).catch(() => null);
    if (!map || map.table_id !== table.id) return { ok: false, error: "mapa inválido" };

    const walls = map.walls || [];
    const wall = walls.find((item) => item.id === data.wallId);
    if (!wall) return { ok: false, error: "elemento não encontrado" };
    if (!isDoor(wall)) return { ok: false, error: "não é uma porta" };

    if (!isGm) {
      if (wall.player_usable === false) return { ok: false, error: "porta sem permissão de uso" };
      const token = (map.tokens || []).find((item) => item.owner_id === context.user.id && item.visible !== false);
      if (!token) return { ok: false, error: "você não tem um token neste mapa" };
      const cell = Number(map.cell_size) || 64;
      const middle = { x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2 };
      const distance = Math.hypot(token.x - middle.x, token.y - middle.y) / cell;
      const range = Number(wall.interaction_range) || 2;
      if (distance > range) return { ok: false, error: "fora de alcance da porta" };
    }

    const next = toggledDoor(wall);
    await admin.entities.BattleMap.update(map.id, {
      walls: walls.map((item) => (item.id === wall.id ? next : item)),
    });
    return { ok: true, open: next.open };
  });

/**
 * Entrar em uma mesa pelo código de convite. Precisa do servidor porque as
 * regras de acesso impedem um visitante de ler mesas das quais ainda não participa.
 */
export const joinTableByCode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ code: z.string().min(3).max(24) }))
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const code = data.code.trim().toUpperCase();
    const found = await admin.entities.GameTable.filter({ invite_code: code });
    const table = (Array.isArray(found) ? found : found?.items || [])[0];
    if (!table) return { ok: false, error: "Código de convite inválido." };

    const user = context.user;
    const members = table.members || [];
    if (table.created_by_id === user.id || members.includes(user.id)) {
      return { ok: true, tableId: table.id, name: table.name, already: true };
    }

    const info = table.member_info || [];
    await admin.entities.GameTable.update(table.id, {
      members: [...members, user.id],
      member_info: [
        ...info,
        { user_id: user.id, name: user.full_name || user.email, email: user.email, role: "player" },
      ],
    });

    // Registros já existentes passam a ser visíveis para o novo participante.
    const shared = [
      admin.entities.GameSession,
      admin.entities.Combat,
      admin.entities.DiceRoll,
      admin.entities.JournalEntry,
      admin.entities.BattleMap,
    ];
    for (const entity of shared) {
      await entity.updateMany({ table_id: table.id }, { $addToSet: { member_ids: user.id } });
    }

    return { ok: true, tableId: table.id, name: table.name };
  });

/**
 * Executa as automações de uma mesa para um gatilho.
 *
 * Roda no servidor para que jogadores também possam disparar eventos (dano, cura,
 * turno) sem depender das permissões de escrita do mestre, e para que as alterações
 * sejam acumuladas e gravadas de uma vez. O executor não emite novos gatilhos,
 * o que impede ciclos, e respeita limite de execuções e tempo de recarga.
 */
export const runTableAutomations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      tableId: z.string().min(1),
      trigger: z.string().min(1).max(40),
      characterId: z.string().optional(),
      amount: z.number().min(0).max(100000).optional(),
      onlyId: z.string().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const admin = context.getBase44().asServiceRole;
    const user = context.user;

    const table = await admin.entities.GameTable.get(data.tableId).catch(() => null);
    if (!table) return { applied: [] };

    const members = [table.created_by_id, ...(table.members || [])].filter(Boolean);
    if (!members.includes(user.id)) return { applied: [] };

    if (!TRIGGERS.some((item) => item.value === data.trigger)) return { applied: [] };

    const page = data.onlyId
      ? [await admin.entities.Automation.get(data.onlyId).catch(() => null)]
      : await admin.entities.Automation.filter(
          { table_id: table.id, enabled: true, trigger: data.trigger },
          { sort: "-priority", limit: MAX_AUTOMATIONS_PER_EVENT },
        );

    const automations = asArray(page)
      .filter((item) => item && item.table_id === table.id && item.enabled !== false)
      .slice(0, MAX_AUTOMATIONS_PER_EVENT);
    if (automations.length === 0) return { applied: [] };

    const states = asArray(
      await admin.entities.NarrativeState.filter({ table_id: table.id, archived: false }, { limit: 100 }),
    );

    const character = data.characterId
      ? await admin.entities.Character.get(data.characterId).catch(() => null)
      : null;

    const system = systemByKey(table.genre);
    const rules = table.rules?.resources?.length ? table.rules : system?.rules;
    const resourceKey = rules?.resources?.[0]?.key;

    const draft = {
      character,
      states: states.map((state) => ({ ...state })),
      messages: [],
      changedStates: new Set(),
      characterChanged: false,
    };

    const applied = [];
    const automationUpdates = [];

    for (const automation of automations) {
      if ((Number(automation.run_limit) || 0) > 0 && (Number(automation.run_count) || 0) >= automation.run_limit) {
        continue;
      }
      const cooldown = Number(automation.cooldown_minutes) || 0;
      if (cooldown > 0 && automation.last_run_at) {
        const elapsed = Date.now() - new Date(automation.last_run_at).getTime();
        if (elapsed < cooldown * 60000) continue;
      }

      const automationContext = buildContext({
        character: draft.character,
        states: draft.states,
        resourceKey,
        amount: data.amount || 0,
        trigger: data.trigger,
      });
      if (!conditionsPass(automation, automationContext)) continue;

      const labels = [];
      planActions(automation).forEach((action) => {
        const label = applyEffect(action, draft, resourceKey);
        if (label) labels.push(label);
      });
      if (labels.length === 0) continue;

      applied.push({ name: automation.name, labels });
      automationUpdates.push({
        id: automation.id,
        run_count: (Number(automation.run_count) || 0) + 1,
        last_run_at: new Date().toISOString(),
        log: [
          ...(automation.log || []),
          { at: new Date().toISOString(), trigger: data.trigger, text: labels.join(" · ") },
        ].slice(-30),
      });
    }

    if (applied.length === 0) return { applied: [] };

    if (draft.characterChanged && draft.character?.id) {
      await admin.entities.Character.update(draft.character.id, {
        resources: draft.character.resources,
        conditions: draft.character.conditions,
        inventory: draft.character.inventory,
        xp: draft.character.xp,
      });
    }

    for (const state of draft.states) {
      if (!draft.changedStates.has(state.id)) continue;
      await admin.entities.NarrativeState.update(state.id, {
        progress: state.progress,
        value: state.value,
        history: state.history,
      });
    }

    for (const message of draft.messages) {
      await admin.entities.JournalEntry.create({
        table_id: table.id,
        gm_id: table.created_by_id,
        member_ids: members,
        title: applied[0]?.name || "Automação",
        body: message,
        kind: "event",
        visibility: "players",
        author_name: "Automação",
        occurred_at: new Date().toISOString(),
      });
    }

    if (automationUpdates.length > 0) {
      await admin.entities.Automation.bulkUpdate(automationUpdates);
    }

    return { applied };
  });