import Operations from "./Operations";
import { Providers, OAuthCallback } from "./Social";
import { Access } from "./Access";
import { createContext, useContext, useState, useEffect } from "react";
import { useRouter } from "next/router";
import { request } from "./client";
const Context = createContext(null);
export const useAuth = () => useContext(Context);
function Code() {
  return (
    <input
      className="arcane-field"
      name="code"
      placeholder="Código de 6 dígitos"
      pattern="[0-9]{6}"
      inputMode="numeric"
      autoComplete="one-time-code"
      required
    />
  );
}
export function Session({ children }) {
  const router = useRouter();
  const path = router.query.path?.[0];
  const [user, setUser] = useState();
  const [mode, setMode] = useState(
    {
      register: "register",
      "confirm-email": "confirm",
      "forgot-password": "forgot",
      "reset-password": "reset",
    }[path] || "login",
  );
  const [otp, setOtp] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => request("me/").then(setUser);
  useEffect(() => {
    refresh().catch(() => setUser(null));
  }, []);
  function change(next, msg = "") {
    setMode(next);
    setOtp(false);
    setMessage(msg);
  }
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      if (mode === "confirm") {
        const token = new URLSearchParams(location.hash.slice(1)).get("token");
        const result = await request(
          "confirm-email/",
          "POST",
          { token },
          false,
        );
        await router.replace("/login");
        change("login", result.detail);
        return;
      }
      if (mode === "forgot" || mode === "reset") {
        if (mode === "reset")
          Object.assign(
            data,
            Object.fromEntries(new URLSearchParams(location.hash.slice(1))),
          );
        const result = await request(mode + "-password/", "POST", data, false);
        if (mode === "reset") {
          setUser(null);
          await router.replace("/login");
        }
        change("login", result.detail);
        return;
      }
      const account = await request(
        mode === "resend" ? "resend-confirmation/" : mode + "/",
        "POST",
        data,
        false,
      );
      if (account.confirmation_required) {
        change("resend", account.detail);
        return;
      }
      if (account.mfa_required) {
        setOtp(true);
        setMessage(
          "Use o autenticador ou um código de recuperação de 16 caracteres.",
        );
        return;
      }
      setUser(account);
      if (
        [
          "register",
          "login",
          "forgot-password",
          "reset-password",
          "confirm-email",
        ].includes(path)
      )
        await router.replace("/");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (path === "oauth")
    return <OAuthCallback provider={router.query.path[1]} />;
  if (user === undefined) return null;
  if (!user || ["reset", "confirm"].includes(mode))
    return <Access {...{ mode, otp, busy, message, change, submit }} />;
  return (
    <Context.Provider
      value={{
        user,
        refresh,
        logout: async () => {
          await request("logout/", "POST", {});
          location.assign("/");
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function Security() {
  const { user, refresh } = useAuth();
  const [codes, setCodes] = useState([]);
  const [setup, setSetup] = useState();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      const result = await request("mfa/", "POST", {
        ...data,
        action: user.mfa
          ? e.nativeEvent.submitter?.value || "disable"
          : setup
            ? "confirm"
            : "start",
        challenge: setup?.challenge,
      });
      if (result.secret) {
        setSetup(result);
        setMessage("");
        return;
      }
      setCodes(result.recovery_codes || []);
      form.reset();
      setSetup(null);
      await refresh();
      setMessage(
        result.mfa ? "Segundo fator ativado." : "Segundo fator desativado.",
      );
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {" "}
      <form onSubmit={submit} className="space-y-3">
        <h2>Autenticação em dois fatores</h2>
        <p className="text-sm text-muted-foreground">
          {user.mfa
            ? "Ativa. Para desativar, confirme a senha e o código atual."
            : "Confirme sua senha para configurar um aplicativo autenticador."}
        </p>
        <input
          className="arcane-field"
          name="password"
          type="password"
          placeholder="Senha atual"
          required
        />
        {setup && (
          <>
            <p>
              Adicione esta chave ao autenticador como código baseado em tempo.
              Confirme em até cinco minutos.
            </p>
            <code className="break-all">{setup.secret}</code>
          </>
        )}
        {(user.mfa || setup) && <Code />}
        <p role="status">{message}</p>
        <button
          className="bg-primary text-primary-foreground p-2 rounded-lg"
          disabled={busy}
        >
          {user.mfa ? "Desativar" : setup ? "Confirmar ativação" : "Configurar"}
        </button>
        {user.mfa && (
          <button value="regenerate" className="ml-3" disabled={busy}>
            Gerar novos códigos ({user.recovery_count} restantes)
          </button>
        )}
        {setup && (
          <button className="ml-4" type="button" onClick={() => setSetup(null)}>
            Cancelar
          </button>
        )}
      </form>
      {codes.length > 0 && (
        <section className="panel p-4 space-y-3">
          <strong>Guarde seus códigos de recuperação agora</strong>
          <p>
            Esta lista só aparece uma vez. Cada código permite uma entrada. A
            nova lista invalida a anterior.
          </p>
          <pre>{codes.join("\n")}</pre>
          <a
            className="underline"
            href={
              "data:text/plain;charset=utf-8," +
              encodeURIComponent(codes.join("\n"))
            }
            download="codigos-rpg.txt"
          >
            Baixar TXT
          </a>
          <button className="ml-4" onClick={() => setCodes([])}>
            Já salvei
          </button>
        </section>
      )}
      <Providers user={user} refresh={refresh} />
      {user.staff && <Operations />}
      <Devices />
    </>
  );
}
function Devices() {
  const [details, setDetails] = useState();
  const [error, setError] = useState("");
  const load = () =>
    request("sessions/")
      .then(setDetails)
      .catch((err) => setError(err.message));
  useEffect(() => {
    load();
  }, []);
  async function revoke(body) {
    try {
      await request("sessions/", "POST", body);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <section className="space-y-3 border-t pt-4">
      <h2>Sessões ativas</h2>
      {error && <p role="alert">{error}</p>}
      {details?.sessions.map((item) => (
        <article className="panel p-3 break-words text-sm" key={item.sid}>
          <p>{item.browser}</p>
          <p>
            Início {new Date(item.created).toLocaleString("pt-BR")} · Último uso{" "}
            {new Date(item.active_at).toLocaleString("pt-BR")}
          </p>
          {item.current ? (
            <strong>Este dispositivo</strong>
          ) : (
            <button
              className="underline"
              onClick={() => revoke({ sid: item.sid })}
            >
              Encerrar sessão
            </button>
          )}
        </article>
      ))}
      {details?.sessions.length > 1 && (
        <button className="underline" onClick={() => revoke({ others: true })}>
          Encerrar todas as outras sessões
        </button>
      )}
      <details>
        <summary>Eventos de segurança</summary>
        {details?.events.map((e, i) => (
          <p key={i} className="text-sm">
            {new Date(e.created).toLocaleString("pt-BR")} · {e.action}
          </p>
        ))}
      </details>
    </section>
  );
}
