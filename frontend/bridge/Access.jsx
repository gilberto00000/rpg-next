import { Providers } from "./Social";
import { memo, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  UserRound,
  LoaderCircle,
} from "lucide-react";

const modes = {
  confirm: ["Confirme o e-mail", "Confirmar e-mail"],
  resend: ["Verifique sua caixa", "Reenviar link"],
  login: ["Bem-vindo de volta", "Entrar"],
  register: ["Crie sua conta", "Cadastrar"],
  forgot: ["Recuperar senha", "Enviar link"],
  reset: ["Nova senha", "Redefinir senha"],
};

const Sky = memo(function Sky() {
  return (
    <div aria-hidden="true" className="quest-sky">
      {Array.from({ length: 38 }, (_, i) => (
        <i
          key={i}
          style={{
            left: ((i * 37.13) % 100) + "%",
            bottom: ((i * 73.91) % 91) + "%",
            animationDelay: -i * 2.71 + "s",
            animationDuration: 8 + (i % 9) + "s",
          }}
        />
      ))}
    </div>
  );
});

function Field({ icon: Icon, placeholder, ...props }) {
  const [visible, setVisible] = useState(false);
  const password = props.type === "password";
  const Toggle = visible ? EyeOff : Eye;
  return (
    <div className="access-field">
      <Icon aria-hidden="true" size={20} strokeWidth={1.5} />
      <input
        {...props}
        aria-label={placeholder}
        placeholder={placeholder}
        required
        type={visible ? "text" : props.type}
      />
      {password && (
        <button
          type="button"
          aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
          onClick={() => setVisible(!visible)}
        >
          <Toggle aria-hidden="true" size={19} strokeWidth={1.6} />
        </button>
      )}
    </div>
  );
}

export function Access({ mode, otp, busy, message, change, submit }) {
  const login = mode === "login",
    register = mode === "register";
  const [heading, label] = modes[mode];
  return (
    <main className="access">
      <Sky />
      <section aria-labelledby="access-title" className="access-card">
        <div className="access-emblem" aria-hidden="true">
          <svg
            viewBox="0 0 60 60"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          >
            <path d="M30 3 54 17v26L30 57 6 43V17Z M30 3v12L6 17l10 22L6 43m48 0-10-4 10-22-24-2-14 24 14 18 14-18-14-24m-14 24h28" />
          </svg>
        </div>
        <div className="access-brand">RPG Manager</div>
        <form onSubmit={submit} key={mode} aria-busy={busy}>
          <h1 id="access-title">{heading}</h1>
          {mode === "forgot" && (
            <p>Informe seu e-mail para receber o link de redefinição.</p>
          )}
          {register && (
            <Field
              icon={UserRound}
              name="full_name"
              placeholder="Nome"
              autoComplete="name"
              maxLength={150}
            />
          )}
          {!["reset", "confirm"].includes(mode) && (
            <Field
              icon={Mail}
              name="email"
              type="email"
              placeholder="E-mail"
              autoComplete="email"
              maxLength={150}
            />
          )}
          {!["forgot", "confirm", "resend"].includes(mode) && (
            <Field
              icon={LockKeyhole}
              name="password"
              type="password"
              placeholder={mode === "reset" ? "Nova senha" : "Senha"}
              autoComplete={login ? "current-password" : "new-password"}
              minLength={login ? undefined : 8}
              maxLength={256}
            />
          )}
          {otp && (
            <Field
              icon={KeyRound}
              name="code"
              placeholder="Código TOTP ou de recuperação"
              pattern="([0-9]{6}|[a-fA-F0-9]{16})"
              autoFocus
              autoComplete="one-time-code"
            />
          )}
          {login && (
            <button
              type="button"
              className="access-forgot"
              disabled={busy}
              onClick={() => change("forgot")}
            >
              Esqueci minha senha
            </button>
          )}
          {login && (
            <button
              type="button"
              disabled={busy}
              className="access-forgot"
              onClick={() => change("resend")}
            >
              Reenviar confirmação
            </button>
          )}
          {register && <small>Use pelo menos 8 caracteres.</small>}
          {message && <p role="status">{message}</p>}
          <button className="access-submit" disabled={busy}>
            {busy ? (
              <LoaderCircle className="animate-spin" aria-label="Aguarde" />
            ) : (
              <>
                {otp ? "Confirmar código" : label}
                <ArrowRight aria-hidden="true" size={19} />
              </>
            )}
          </button>
          <div className="access-switch">
            {login
              ? "Ainda não tem conta?"
              : register
                ? "Já tem uma conta?"
                : ""}
            <button
              type="button"
              disabled={busy}
              onClick={() => change(login ? "register" : "login")}
            >
              {login ? (
                "Criar conta"
              ) : register ? (
                "Entrar"
              ) : (
                <>
                  <ArrowLeft aria-hidden="true" size={15} /> Voltar para o login
                </>
              )}
            </button>
          </div>
        </form>
        {login && <Providers />}
      </section>
    </main>
  );
}
