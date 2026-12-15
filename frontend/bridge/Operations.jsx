import { useState } from "react";
import { request } from "./client";
export default function Operations() {
  const [info, set] = useState();
  const [status, feedback] = useState("");
  async function load(action, user) {
    try {
      if (action) {
        const text =
          action === "notice" ? prompt("Aviso administrativo") : undefined;
        if (action === "notice" && !text) return;
        if (!confirm("Confirmar operação administrativa?")) return;
        await request("operations/", "POST", { action, user, text });
        feedback("Operação solicitada.");
      }
      set(await request("operations/"));
    } catch (e) {
      feedback(e.message);
    }
  }
  return (
    <section className="border-t space-y-4 pt-5">
      <button className="underline" onClick={() => load()}>
        Painel administrativo · atualizar
      </button>
      {status && <p role="status">{status}</p>}
      {info && (
        <>
          <p>
            {info.users} contas · {info.active} ativas · {info.tables} mesas ·{" "}
            {info.sessions} sessões · {info.files} arquivos ({info.bytes} bytes)
            · {info.devices} dispositivos · {info.notifications} notificações ·{" "}
            {info.queued ?? "—"} tarefas na fila
          </p>
          {info.backup_enabled && (
            <button className="underline" onClick={() => load("backup")}>
              Solicitar backup
            </button>
          )}
          {info.backups?.map((name) => (
            <p key={name} className="break-all text-xs">
              {name}
            </p>
          ))}
          {info.accounts?.map((u) => (
            <article key={u.id} className="panel p-3 flex gap-3 flex-wrap">
              <strong>{u.email}</strong>
              {!u.staff && (
                <>
                  <button onClick={() => load("revoke", u.id)}>
                    Revogar sessões
                  </button>
                  <button
                    onClick={() =>
                      load(u.active ? "suspend" : "activate", u.id)
                    }
                  >
                    {u.active ? "Suspender" : "Ativar"}
                  </button>
                  <button onClick={() => load("notice", u.id)}>Avisar</button>
                </>
              )}
            </article>
          ))}
          {info.events?.map((e, i) => (
            <p key={i}>
              {new Date(e.created).toLocaleString("pt-BR")} · {e.action}
            </p>
          ))}
        </>
      )}
    </section>
  );
}
