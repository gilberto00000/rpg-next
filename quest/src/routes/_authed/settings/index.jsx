import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, LogOut, Save, ShieldCheck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { Field } from "@/components/common/Primitives";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authed/settings/")({
  head: () => ({ meta: [{ title: "Configurações — RPG Manager" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, refresh, logout } = useAuth();
  const [form, setForm] = useState({ full_name: "", avatar_url: "", bio: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setForm({
        full_name: user.full_name || "",
        avatar_url: user.avatar_url || "",
        bio: user.bio || "",
      });
    }
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      await base44.auth.updateMe(form);
      await refresh();
      toast.success("Perfil atualizado.");
    } catch {
      toast.error("Não foi possível salvar o perfil.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="conta" title="Configurações" description="Seu perfil, segurança e sessão." />

      <section className="panel space-y-4 p-5">
        <p className="eyebrow">perfil</p>
        <Field label="Nome">
          <input className="arcane-field" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
        </Field>
        <Field label="E-mail">
          <input className="arcane-field" value={user?.email || ""} disabled />
        </Field>
        <Field label="Foto de perfil (link da imagem)">
          <input
            className="arcane-field"
            value={form.avatar_url}
            onChange={(event) => setForm({ ...form, avatar_url: event.target.value })}
            placeholder="https://…"
          />
        </Field>
        <Field label="Sobre você" hint="Aparece para o grupo nas suas fichas.">
          <textarea className="arcane-field min-h-[80px]" value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} />
        </Field>
        <Button className="gap-2" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Salvar perfil
        </Button>
      </section>

      <section className="panel mt-5 space-y-3 p-5">
        <p className="eyebrow">segurança</p>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm text-foreground">Autenticação em dois fatores</p>
            <p className="text-xs text-muted-foreground">Proteja sua conta com um aplicativo autenticador.</p>
          </div>
          <Link to="/mfa">
            <Button variant="outline" className="gap-2">
              <ShieldCheck className="h-4 w-4" /> gerenciar
            </Button>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div>
            <p className="text-sm text-foreground">Redefinir senha</p>
            <p className="text-xs text-muted-foreground">Enviaremos um link para o seu e-mail.</p>
          </div>
          <Link to="/forgot-password">
            <Button variant="outline">alterar senha</Button>
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
          <div>
            <p className="text-sm text-foreground">Encerrar sessão</p>
            <p className="text-xs text-muted-foreground">Sair deste dispositivo.</p>
          </div>
          <Button variant="outline" className="gap-2" onClick={() => logout()}>
            <LogOut className="h-4 w-4" /> sair
          </Button>
        </div>
      </section>
    </div>
  );
}