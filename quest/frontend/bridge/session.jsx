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
      const account = await request(mode + "/", "POST", data, false);
      if (account.mfa_required) {
        setOtp(true);
        setMessage("Digite o código do aplicativo autenticador.");
        return;
      }
      setUser(account);
      if (
        ["register", "login", "forgot-password", "reset-password"].includes(
          path,
        )
      )
        await router.replace("/");
    } catch (err) {
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (user === undefined) return null;
  if (!user || mode === "reset")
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
        action: user.mfa ? "disable" : setup ? "confirm" : "start",
        challenge: setup?.challenge,
      });
      if (result.secret) {
        setSetup(result);
        setMessage("");
        return;
      }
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
      {setup && (
        <button className="ml-4" type="button" onClick={() => setSetup(null)}>
          Cancelar
        </button>
      )}
    </form>
  );
}
