import WorldMap from "./WorldMap";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { request } from "./client";
import { Button } from "@/components/ui/button";

const modules = {
  quest: [
    "Missões",
    "category description lines duration requires faction delta reward item",
  ],
  dialogue: [
    "Diálogos",
    "description lines requires quest faction delta reward item",
  ],
  faction: ["Facções", "category description delta"],
  link: ["Relações", "item category description delta"],
  map: ["Mapas", ""],
  scene: ["Preparação", "category description duration"],
  event: ["Eventos", "description duration repeat reward"],
  weather: ["Clima", "item category duration quantity"],
  travel: ["Viagens", "item category description duration price"],
  shop: ["Lojas", "category price quantity repeat faction"],
  recipe: ["Fabricação", "category lines price quantity duration"],
  random: ["Tabelas", "lines"],
  generator: ["Gerador", "category item"],
  vehicle: ["Veículos", "category description lines quantity price duration"],
  challenge: ["Rede fictícia", "lines quantity reward"],
  form: ["Formas", "category description duration price"],
};
const labels = {
  name: "Nome",
  description: "Descrição",
  category: "Categoria",
  duration: "Duração em horas",
  quantity: "Quantidade",
  price: "Custo",
  reward: "Moedas (+/−)",
  item: "Item de recompensa",
  lines: "Uma entrada por linha",
  requires: "Missão prévia",
  faction: "Facção",
  delta: "Reputação (+/−)",
  quest: "Missão a avançar",
  repeat: "Repetir após horas (0 desativa)",
  dayLength: "Horas por dia",
  monthLength: "Dias por mês",
  months: "Meses por ano",
  hours: "Avançar em horas",
};
const custom = {
  quest: {
    lines: "Objetivos, um por linha",
    duration: "Prazo após início (0 sem prazo)",
  },
  dialogue: {
    name: "Interlocutor",
    description: "Fala",
    lines: "Respostas, uma por linha",
  },
  faction: { delta: "Reputação inicial" },
  link: { name: "Origem", item: "Destino", delta: "Intensidade" },
  event: { duration: "Primeira ocorrência em horas" },
  scene: { duration: "Início previsto em horas" },
  shop: {
    name: "Produto",
    price: "Preço unitário",
    category: "Nome da loja",
    quantity: "Estoque inicial",
    repeat: "Repor após horas (0 desativa)",
  },
  recipe: {
    name: "Produto",
    lines: "Materiais, um por linha (ex. Ferro:2)",
    duration: "Horas de produção (0 imediata)",
  },
  travel: { name: "Origem → destino", category: "Transporte", item: "Região" },
  weather: {
    item: "Região",
    category: "Fenômeno",
    quantity: "Atraso de viagem em horas",
  },
  random: { lines: "Resultado|peso por linha (ex. Chuva|3)" },
  vehicle: {
    price: "Escudos",
    duration: "Combustível",
    quantity: "Integridade",
    lines: "Tripulação",
  },
  generator: { item: "Semente" },
  challenge: {
    lines: "Nós em ordem, um por linha",
    quantity: "Dificuldade d20",
  },
  form: { category: "Tipo de poder", description: "Efeitos e limitações" },
};
const status = {
  ready: "Disponível",
  active: "Em andamento",
  done: "Concluído",
  failed: "Fracassou",
  cancelled: "Cancelado",
  paused: "Pausa",
};
const numbers =
  "duration repeat quantity price reward delta hours months dayLength monthLength".split(
    " ",
  );
function Form({ action, kind, fields, world, send, label, busy }) {
  const entries = world.entries;
  return (
    <form
      className="grid gap-3 md:grid-cols-2"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const values = Object.fromEntries(new FormData(form));
        try {
          await send({ action, kind, ...values });
          if (action === "add") form.reset();
        } catch {
          /* toast handled by mutation */
        }
      }}
    >
      {fields.split(" ").map((key) => (
        <label key={key} className="text-sm space-y-1">
          <span>{custom[kind]?.[key] || labels[key]}</span>
          {["description", "lines"].includes(key) ? (
            <textarea
              className="arcane-field"
              name={key}
              rows={3}
              maxLength={1500}
            />
          ) : ["faction", "quest", "requires"].includes(key) ? (
            <select className="arcane-field" name={key}>
              <option value="">Nenhuma</option>
              {entries
                .filter(
                  (e) => e.kind === (key === "faction" ? "faction" : "quest"),
                )
                .map((e) => (
                  <option value={e.id} key={e.id}>
                    {e.name}
                  </option>
                ))}
            </select>
          ) : numbers.includes(key) ? (
            <input
              className="arcane-field"
              type="number"
              name={key}
              min={["reward", "delta"].includes(key) ? -100000 : 0}
              defaultValue={
                world[key] ?? (["hours", "quantity"].includes(key) ? 1 : 0)
              }
              required
            />
          ) : (
            <input
              className="arcane-field"
              name={key}
              required={
                key === "name" ||
                (key === "item" && ["link", "weather", "travel"].includes(kind))
              }
              defaultValue={
                action === "calendar" && key === "name" ? world.era : ""
              }
              maxLength={90}
            />
          )}
        </label>
      ))}
      {action === "add" && (
        <label className="text-sm">
          <input
            name="secret"
            type="checkbox"
            defaultChecked={kind === "scene"}
          />{" "}
          Registrar só para o mestre
        </label>
      )}
      {action === "calendar" && (
        <label className="text-sm">
          <input
            name="dynamic"
            type="checkbox"
            defaultChecked={world.dynamic}
          />{" "}
          Preço dinâmico por estoque
        </label>
      )}
      <Button disabled={busy}>{label}</Button>
    </form>
  );
}
function Entry({ e, gm, send, world, busy }) {
  const { kind, status: phase } = e;
  const active = phase === "active";
  const run = (action, extra = {}) =>
    send({ action, id: e.id, ...extra }).catch(() => {});
  const button = (action, label, extra) =>
    gm && (
      <Button
        disabled={busy}
        variant="outline"
        size="sm"
        onClick={() => run(action, extra)}
      >
        {label}
      </Button>
    );
  const byId = (id) => world.entries.find((v) => v.id === id)?.name;
  return (
    <article className="panel p-4 space-y-3 min-w-0 break-words">
      <div className="flex gap-3 flex-wrap items-center justify-between">
        <h3 className="text-2xl">
          {e.name}
          {e.target && " → " + e.target}
        </h3>
        <span className="text-sm text-muted-foreground">
          {e.secret ? "Privado · " : ""}
          {status[phase]}
        </span>
      </div>
      <p className="text-sm whitespace-pre-wrap">
        {[e.category, e.region, e.description, e.crew]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p className="text-sm text-muted-foreground">
        {[
          e.requires && "Após " + byId(e.requires),
          e.faction && byId(e.faction),
          e.item,
          e.reward ? "Moedas " + e.reward : null,
          e.due && "Hora " + e.due,
          e.remaining && active ? "Faltam " + e.remaining + "h" : null,
          e.duration && !active && kind !== "vehicle" ? e.duration + "h" : null,
          e.price && kind !== "vehicle" && kind !== "shop"
            ? "Custo " + e.price
            : null,
          e.score !== undefined ? "Pontuação " + e.score : null,
          e.materials?.map(([name, qty]) => qty + " × " + name).join(", "),
          e.options
            ?.map(([name, weight]) => name + " (" + weight + ")")
            .join(", "),
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {e.result && <p className="font-semibold">{e.result}</p>}
      {e.objectives?.map((obj, index) => (
        <label key={index} className="block">
          <input
            type="checkbox"
            disabled={!gm || !active || busy}
            checked={obj.done}
            onChange={() => run("objective", { index })}
          />{" "}
          {obj.text}
        </label>
      ))}
      {e.answer ? (
        <p>Resposta · {e.answer}</p>
      ) : (
        e.choices?.map((choice, index) => (
          <div key={index} className="flex flex-wrap items-center gap-2">
            {gm ? button("choose", choice, { index }) : choice} →{" "}
            {byId(e.branches[index]) || "Fim"}
            {gm && (
              <select
                className="arcane-field"
                value=""
                disabled={busy}
                onChange={(ev) =>
                  run("connect", { index, target: ev.target.value })
                }
              >
                <option value="" disabled>
                  Conectar próxima fala
                </option>
                {world.entries
                  .filter((v) => v.kind === "dialogue" && v.id !== e.id)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} · {v.description}
                    </option>
                  ))}
              </select>
            )}
          </div>
        ))
      )}
      {kind === "shop" && (
        <p>
          {e.stock} disponíveis · {e.cost} moedas cada
        </p>
      )}
      {kind === "vehicle" && (
        <p>
          Integridade {e.hull}/{e.maximum} · Escudo {e.shield} · Combustível{" "}
          {e.fuel}
        </p>
      )}
      {kind === "challenge" && (
        <p>
          {e.nodes[e.progress] || "Concluído"} · {e.progress}/{e.nodes.length} ·
          Alerta {e.alert} · Último d20 {e.roll || "—"}
        </p>
      )}
      <div className="flex gap-2 flex-wrap">
        {((["quest", "scene", "travel", "recipe", "form"].includes(kind) &&
          phase === "ready") ||
          (["recipe", "form"].includes(kind) && phase === "done")) &&
          button("start", kind === "recipe" ? "Fabricar" : "Iniciar")}
        {active && ["scene", "quest"].includes(kind) && (
          <>
            {button("finish", "Concluir")}
            {button("fail", "Fracassar")}
          </>
        )}
        {kind === "travel" && (active || phase === "paused") && (
          <>
            {active ? button("pause", "Pausar") : button("resume", "Retomar")}
            {button("cancel", "Cancelar")}
          </>
        )}
        {kind === "shop" && (
          <>
            {button("buy", "Comprar")}
            {button("sell", "Vender por " + Math.floor(e.cost / 2))}
          </>
        )}
        {kind === "vehicle" && (
          <>
            {button("move", "Manobrar")}
            {button("impact", "Impacto")}
            {button("repair", "Reparar")}
          </>
        )}
        {kind === "challenge" &&
          phase !== "done" &&
          button("attempt", "Testar d20")}
        {kind === "random" && button("roll", "Sortear")}
        {e.score !== undefined && (
          <>
            {button("score", "−1", { delta: -1 })}
            {button("score", "+1", { delta: 1 })}
          </>
        )}
      </div>
    </article>
  );
}
export default function World({ table, gm }) {
  const client = useQueryClient();
  const key = ["world", table.id],
    path = "world/" + table.id + "/";
  const [view, setView] = useState("Lista");
  const [kind, select] = useState("quest");
  const { data: world, isError } = useQuery({
    queryKey: key,
    queryFn: () => request(path),
  });
  const mutation = useMutation({
    mutationFn: (data) =>
      request(path, "POST", { revision: world.revision, ...data }),
    onSuccess: (next) =>
      client.setQueryData(key, (current) =>
        current?.revision > next.revision ? current : next,
      ),
    onError: (err) => {
      toast.error(err.message);
      client.invalidateQueries({ queryKey: key });
    },
  });
  if (!world)
    return <p>{isError ? "Erro ao abrir o mundo." : "Carregando mundo…"}</p>;
  const day = Math.floor(world.hour / world.dayLength),
    month = Math.floor(day / world.monthLength);
  const props = {
    world,
    send: mutation.mutateAsync,
    busy: mutation.isPending,
    gm,
  };
  const rows = world.entries.filter((e) => e.kind === kind);
  if (kind === "scene") rows.sort((a, b) => a.due - b.due);
  return (
    <section className="space-y-5">
      <div className="panel p-5 space-y-3">
        <p className="eyebrow">Calendário narrativo · hora {world.hour}</p>
        <h2 className="text-2xl">
          {world.era} · Ano {Math.floor(month / world.months) + 1}, mês{" "}
          {(month % world.months) + 1}, dia {(day % world.monthLength) + 1},{" "}
          {world.hour % world.dayLength}h
        </h2>
        <p className="text-sm">
          Grupo · {world.coins} moedas{" "}
          {world.inventory.map((i) => " · " + i.qty + " × " + i.name)}
        </p>
        {gm && (
          <>
            {!world.packs?.length && (
              <details>
                <summary className="cursor-pointer mb-2">
                  Pacote inicial do gênero
                </summary>
                <p className="text-sm mb-2">
                  Adiciona missão, facção, diálogo, loja, receita, rota,
                  veículo, tabela e cena de preparação. Os registros existentes
                  serão mantidos.
                </p>
                <Button
                  disabled={mutation.isPending}
                  onClick={() => mutation.mutate({ action: "pack" })}
                >
                  Adicionar à campanha
                </Button>
              </details>
            )}
            <Form
              {...props}
              fields="hours"
              label="Avançar tempo"
              action="advance"
            />
            <details>
              <summary className="cursor-pointer mb-2">
                Configurar era e preços
              </summary>
              <Form
                {...props}
                fields="name dayLength monthLength months"
                label="Salvar"
                action="calendar"
              />
            </details>
            <details>
              <summary className="cursor-pointer mb-2">
                Ajustar caixa e adicionar material
              </summary>
              <Form
                {...props}
                fields="reward item quantity"
                label="Registrar"
                action="deposit"
              />
            </details>
          </>
        )}
      </div>
      <nav className="flex flex-wrap gap-2">
        {Object.entries(modules)
          .filter(([k]) => gm || !["map", "scene"].includes(k))
          .map(([k, [label]]) => (
            <Button
              key={k}
              size="sm"
              variant={kind === k ? "default" : "outline"}
              onClick={() => select(k)}
            >
              {label}
            </Button>
          ))}
      </nav>
      {kind === "map" && gm && <WorldMap table={table} />}
      {kind !== "map" && gm && (
        <details key={kind} className="panel p-4">
          <summary className="cursor-pointer mb-2">
            Novo registro · {modules[kind][0]}
          </summary>
          <Form
            {...props}
            kind={kind}
            action="add"
            fields={"name " + modules[kind][1]}
            label="Criar"
          />
        </details>
      )}
      {kind !== "map" && !rows.length && (
        <p className="text-muted-foreground">
          Nenhum registro disponível nesta categoria.
        </p>
      )}
      {kind === "scene" && (
        <div className="flex flex-wrap gap-2">
          {["Lista", "Quadro", "Linha do tempo"].map((v) => (
            <Button
              size="sm"
              key={v}
              variant={view === v ? "default" : "outline"}
              onClick={() => setView(v)}
            >
              {v}
            </Button>
          ))}
        </div>
      )}
      {["link", "quest", "dialogue"].includes(kind) && rows.length > 0 && (
        <Graph rows={rows} kind={kind} />
      )}
      {kind === "scene" && view === "Quadro" ? (
        <div className="grid gap-3 lg:grid-cols-3">
          {["ready", "active", "done"].map((stage) => (
            <section key={stage} className="space-y-3 min-w-0">
              <h3 className="text-xl">
                {stage === "done" ? "Encerrado" : status[stage]}
              </h3>
              {rows
                .filter(
                  (e) =>
                    e.status === stage ||
                    (stage === "done" && e.status === "failed"),
                )
                .map((e) => (
                  <Entry key={e.id} e={e} {...props} />
                ))}
            </section>
          ))}
        </div>
      ) : kind === "scene" && view === "Linha do tempo" ? (
        <ol className="border-l-2 border-primary/40 pl-5">
          {rows.map((e) => (
            <li className="space-y-2 pb-4" key={e.id}>
              <p className="eyebrow">Hora {e.due}</p>
              <Entry e={e} {...props} />
            </li>
          ))}
        </ol>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((e) => (
            <Entry key={e.id} e={e} {...props} />
          ))}
        </div>
      )}
      {gm && (
        <details className="panel p-4">
          <summary className="cursor-pointer">Histórico do mundo</summary>
          {world.history
            .slice()
            .reverse()
            .map((v, i) => (
              <p key={i} className="mt-2 text-sm">
                Hora {v.hour} · {v.text}
              </p>
            ))}
        </details>
      )}
    </section>
  );
}

function Graph({ rows, kind }) {
  const nodes = new Map();
  const links = [];
  rows.forEach((e) => {
    if (kind === "link") {
      nodes.set(e.name, e.name);
      nodes.set(e.target, e.target);
      links.push([e.name, e.target, e.category]);
    } else {
      nodes.set(e.id, e.name);
      if (e.requires && kind === "quest")
        links.push([e.requires, e.id, "Prévia"]);
      if (kind === "dialogue")
        Object.entries(e.branches).forEach(([i, id]) =>
          links.push([e.id, id, e.choices[i]]),
        );
    }
  });
  if (!links.length) return null;
  const radius = Math.max(135, nodes.size * 26);
  const size = radius * 2 + 190;
  const points = new Map(
    Array.from(nodes.keys()).map((id, i) => [
      id,
      [
        size / 2 + radius * Math.cos((i * 2 * Math.PI) / nodes.size),
        size / 2 + radius * Math.sin((i * 2 * Math.PI) / nodes.size),
      ],
    ]),
  );
  return (
    <details className="panel p-4" open={nodes.size <= 8}>
      <summary className="cursor-pointer">Grafo de caminhos</summary>
      <div className="overflow-auto max-h-96">
        <svg
          className="mx-auto"
          width={size}
          height={size}
          aria-label="Grafo de caminhos"
        >
          <defs>
            <marker
              id="edge-arrow"
              viewBox="0 0 10 10"
              refX={8}
              refY={5}
              markerWidth={6}
              markerHeight={6}
              orient="auto"
            >
              <path d="M0,0L10,5L0,10Z" className="fill-primary" />
            </marker>
          </defs>
          {links.map(([from, to, label], i) => {
            const a = points.get(from),
              b = points.get(to);
            if (!a || !b) return null;
            const dx = b[0] - a[0],
              dy = b[1] - a[1];
            const scale = Math.max(Math.abs(dx) / 67, Math.abs(dy) / 18, 1);
            return (
              <line
                key={i}
                x1={a[0]}
                y1={a[1]}
                x2={b[0] - dx / scale}
                y2={b[1] - dy / scale}
                markerEnd="url(#edge-arrow)"
                strokeWidth={2}
                className="stroke-primary"
              >
                <title>{label}</title>
              </line>
            );
          })}
          {Array.from(nodes).map(([id, name]) => (
            <g
              key={id}
              transform={"translate(" + points.get(id).join(" ") + ")"}
            >
              <title>{name}</title>
              <rect
                x="-65"
                y="-16"
                width="130"
                height="32"
                rx="8"
                className="fill-background stroke-border"
              />
              <text
                textAnchor="middle"
                y="4"
                className="fill-foreground text-xs"
              >
                {name.slice(0, 16)}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </details>
  );
}
