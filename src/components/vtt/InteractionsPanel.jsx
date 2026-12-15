import { useState } from "react";
import { toast } from "sonner";
import { mapInteraction } from "@/lib/server-fns";
import { Button } from "@/components/ui/button";

const kinds = [
  "Baú",
  "Alavanca",
  "Interruptor",
  "Altar",
  "Estátua",
  "Portal",
  "Elevador",
  "Gerador",
  "Terminal",
  "Barricada",
  "Ponte",
  "Fonte",
  "Personalizado",
  "Armadilha",
];
export function InteractionsPanel({
  doc,
  gm,
  table,
  token,
  apply,
  refresh,
  onSelect,
  userId,
}) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const trap = draft?.kind === "Armadilha";
  async function run(action, itemId, event) {
    setBusy(true);
    try {
      const result = await mapInteraction({
        action,
        data: {
          tableId: table.id,
          mapId: doc.id,
          tokenId: token?.id,
          itemId,
          event,
        },
      });
      toast.message(result.message || result.error || "Atualizado");
      await refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }
  function field(key, label, type = "text", options = []) {
    const props = {
      className: "arcane-field",
      value: draft[key] ?? "",
      onChange: (e) =>
        setDraft({
          ...draft,
          [key]: type === "number" ? Number(e.target.value) : e.target.value,
        }),
    };
    return (
      <label className="block">
        {label}
        {options.length ? (
          <select {...props}>
            <option value="">Escolha</option>
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name || o.type || o.id}
              </option>
            ))}
          </select>
        ) : (
          <input type={type} {...props} />
        )}
      </label>
    );
  }
  function save() {
    const key = trap ? "traps" : "objects";
    const states = (
      draft.sequence ||
      draft.states?.join(",") ||
      "Inativo, Ativo"
    )
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!draft.name.trim() || !states.length)
      return toast.error("Nome e estados obrigatórios.");
    const { editing, ...entry } = draft;
    if (trap && entry.state === "Inativo") entry.state = "Armada";
    apply((prev) => ({
      [key]: [
        ...(prev[key] || []).filter((i) => i.id !== draft.id),
        { ...entry, states },
      ],
    }));
    setDraft(null);
  }
  return (
    <section className="panel p-4 space-y-3 text-xs">
      <h3 className="eyebrow">Interações</h3>
      {gm && (
        <>
          {doc.pending_transfer?.target && (
            <Button disabled={busy} onClick={() => run("recoverTransfer")}>
              Recuperar transferência
            </Button>
          )}
          <label className="block">
            Exploração
            <select
              className="arcane-field"
              value={doc.vision?.sharing || "personal"}
              onChange={(e) =>
                apply({
                  vision: {
                    ...doc.vision,
                    enabled: true,
                    sharing: e.target.value,
                  },
                })
              }
            >
              <option value="personal">Individual</option>
              <option value="shared">Grupo inteiro</option>
              <option value="groups">Equipes</option>
            </select>
          </label>
          {doc.vision?.sharing === "groups" &&
            table.member_info?.map((m) => (
              <label key={m.user_id} className="block">
                {m.name}
                <input
                  className="arcane-field"
                  placeholder="Equipe"
                  value={doc.vision_groups?.[m.user_id] || ""}
                  onChange={(e) =>
                    apply({
                      vision_groups: {
                        ...doc.vision_groups,
                        [m.user_id]: e.target.value,
                      },
                    })
                  }
                />
              </label>
            ))}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setDraft({
                name: "",
                id: crypto.randomUUID(),
                kind: kinds[0],
                x: token?.x || 32,
                y: token?.y || 32,
                range: 2,
                radius: 1,
                detect: 10,
                disarm: 10,
                remaining: 1,
                sequence: "Inativo, Ativo",
                state: "Inativo",
              })
            }
          >
            Adicionar objeto ou armadilha
          </Button>
          {draft && (
            <div className="space-y-2">
              {!draft.editing &&
                field(
                  "kind",
                  "Tipo",
                  "text",
                  kinds.map((id) => ({ id })),
                )}
              {field("name", "Nome")}
              {field("description", "Descrição")}
              <div className="grid grid-cols-2 gap-2">
                {field("x", "X (px)", "number")}
                {field("y", "Y (px)", "number")}
                {field("range", "Alcance (células)", "number")}
                {trap ? (
                  <>
                    {field("radius", "Raio", "number")}
                    {field("detect", "Detecção", "number")}
                    {field("disarm", "Desarme", "number")}
                    {field("resist", "Resistência", "number")}
                    {field("damage", "Dano")}
                    {field("remaining", "Ativações", "number")}
                    {field("cooldown", "Recarga (s)", "number")}
                    {field("resource", "Recurso")}
                  </>
                ) : (
                  <>
                    {field("difficulty", "Teste d20", "number")}
                    {field("loot", "Item único")}
                    {field("heal", "Cura")}
                    {field(
                      "door",
                      "Porta",
                      "text",
                      (doc.walls || []).filter((w) =>
                        ["door", "secret", "gate"].includes(w.type),
                      ),
                    )}
                    {field("light", "Luz", "text", doc.lights || [])}
                  </>
                )}
                {field("condition", "Condição")}
              </div>
              {trap ? (
                <label>
                  Estado
                  <select
                    className="arcane-field"
                    value={draft.state === "Inativo" ? "Armada" : draft.state}
                    onChange={(e) =>
                      setDraft({ ...draft, state: e.target.value })
                    }
                  >
                    {["Armada", "Desarmada", "Destruída"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  {field("sequence", "Estados separados por vírgula")}
                  <label>
                    <input
                      type="checkbox"
                      checked={!!draft.secret}
                      onChange={(e) =>
                        setDraft({ ...draft, secret: e.target.checked })
                      }
                    />{" "}
                    Secreto
                  </label>
                </>
              )}
              <p>Revelar para</p>
              {table.member_info?.map((m) => (
                <label className="block" key={m.user_id}>
                  <input
                    type="checkbox"
                    checked={draft.revealed?.includes(m.user_id) || false}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        revealed: e.target.checked
                          ? [...(draft.revealed || []), m.user_id]
                          : draft.revealed.filter((id) => id !== m.user_id),
                      })
                    }
                  />{" "}
                  {m.name}
                </label>
              ))}
              <Button
                size="sm"
                onClick={() => {
                  save();
                }}
              >
                Salvar
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                Cancelar
              </Button>
            </div>
          )}
        </>
      )}
      <p>
        <select
          className="arcane-field"
          aria-label="Token para interação"
          value={token?.id || ""}
          onChange={(e) => onSelect(e.target.value)}
        >
          <option value="">Selecione um token para interagir</option>
          {doc.tokens
            ?.filter((t) => gm || t.owner_id === userId)
            .map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
        </select>
      </p>
      <Button
        disabled={!token || busy}
        size="sm"
        onClick={() => run("detectTrap")}
      >
        Procurar armadilhas
      </Button>
      {["objects", "traps"].map((k) =>
        doc[k]?.map((item) => (
          <div className="border-t pt-2" key={item.id}>
            <p>
              {item.name} · {item.state}
            </p>
            <p>{item.description}</p>
            <Button
              disabled={!token || busy}
              variant="outline"
              size="sm"
              onClick={() =>
                run(k === "objects" ? "useMapObject" : "disarmTrap", item.id)
              }
            >
              {k === "objects" ? "Usar" : "Desarmar"}
            </Button>
            {gm && (
              <>
                {k === "traps" && (
                  <Button
                    disabled={!token || busy}
                    variant="ghost"
                    size="sm"
                    onClick={() => run("triggerTrap", item.id)}
                  >
                    Ativar
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDraft({ ...item, editing: true })}
                >
                  Editar
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    apply({ [k]: doc[k].filter((i) => i.id !== item.id) })
                  }
                >
                  Remover
                </Button>
              </>
            )}
          </div>
        )),
      )}
      {gm && token && (
        <div>
          <p>Aplicar terreno ao token</p>
          {[
            ["start", "Início"],
            ["end", "Fim"],
            ["periodic", "Pulso"],
          ].map(([k, label]) => (
            <Button
              key={k}
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => run("tickTerrain", undefined, k)}
            >
              {label}
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
