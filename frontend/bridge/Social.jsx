import { useState, useEffect } from "react";
import { request } from "./client";
export function Providers({ user, refresh }) {
  const [providers, set] = useState([]);
  const [message, feedback] = useState("");
  useEffect(() => {
    request("oauth/", "GET", undefined, false)
      .then((data) => set(data.providers))
      .catch(() => set([]));
  }, []);
  async function act(e) {
    e.preventDefault();
    const provider = e.nativeEvent.submitter.value;
    try {
      const result = await request(
        "oauth/",
        "POST",
        {
          provider,
          action: !user
            ? "login"
            : user.linked.includes(provider)
              ? "unlink"
              : "link",
          ...Object.fromEntries(new FormData(e.currentTarget)),
        },
        false,
      );
      if (result.url) location.assign(result.url);
      else await refresh();
    } catch (error) {
      feedback(error.message);
    }
  }
  if (!providers.length) return null;
  return (
    <form className="space-y-3 mt-4" onSubmit={act}>
      {user && (
        <>
          <h2>Contas externas</h2>
          <input
            className="arcane-field"
            name="password"
            type="password"
            placeholder="Confirme sua senha"
            required
          />
          {user.mfa && (
            <input
              className="arcane-field"
              name="code"
              placeholder="Código do autenticador"
              required
            />
          )}
        </>
      )}
      {providers.map((name) => (
        <button
          className="w-full rounded-lg border p-2"
          key={name}
          value={name}
        >
          {!user
            ? "Entrar com"
            : user.linked.includes(name)
              ? "Desvincular"
              : "Vincular"}{" "}
          {name === "google" ? "Google" : "Discord"}
        </button>
      ))}
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
export function OAuthCallback({ provider }) {
  const [otp, setOtp] = useState(false);
  const [error, feedback] = useState("");
  async function send(data) {
    try {
      const result = await request(
        "oauth/",
        "POST",
        { ...data, provider },
        false,
      );
      if (result.mfa_required) setOtp(true);
      else location.replace(result.linked ? "/settings" : "/");
    } catch (e) {
      feedback(e.message);
    }
  }
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    if (!query.has("code")) return;
    history.replaceState(null, "", location.pathname);
    send({
      action: "callback",
      code: query.get("code"),
      state: query.get("state"),
    });
  }, []);
  return (
    <main className="access">
      <div className="access-card">
        {otp && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({ action: "verify", code: e.target.elements.code.value });
            }}
          >
            <input
              className="arcane-field"
              name="code"
              placeholder="Código do autenticador"
              required
            />
            <button className="access-submit">Confirmar código</button>
          </form>
        )}
        <p>{error || (!otp && "Verificando sua conta…")}</p>
        <a href="/">Voltar</a>
      </div>
    </main>
  );
}
