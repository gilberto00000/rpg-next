import { useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  BookOpen,
  Dices,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { cn } from "@/lib/utils";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const NAV = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { to: "/tables", label: "Minhas mesas", icon: Dices },
  { to: "/characters", label: "Meus personagens", icon: Users },
  { to: "/library", label: "Biblioteca", icon: BookOpen },
  { to: "/systems", label: "Sistemas de regras", icon: Wand2 },
  { to: "/settings", label: "Configurações", icon: Settings },
];

function Brand() {
  return (
    <Link to="/" className="group flex items-center gap-3">
      <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-primary/40 bg-primary/10 text-primary transition-colors group-hover:bg-primary/20">
        <Dices className="h-5 w-5" />
      </span>
      <span className="leading-none">
        <span className="block font-display text-lg font-semibold tracking-tight text-foreground">
          RPG Manager
        </span>
        <span className="eyebrow mt-1 block">mesas · fichas · regras</span>
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }) {
  const { pathname } = useLocation();
  return (
    <nav className="flex flex-1 flex-col gap-1">
      {NAV.map((item) => {
        const active = item.exact ? pathname === item.to : pathname.startsWith(item.to);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={cn(
              "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all",
              active
                ? "bg-sidebar-accent text-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground",
            )}
          >
            <span
              className={cn(
                "absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-primary transition-opacity",
                active ? "opacity-100" : "opacity-0",
              )}
            />
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-primary" : "")} />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function UserBlock() {
  const { user, logout } = useAuth();
  const initials = (user?.full_name || user?.email || "?").slice(0, 2).toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-background/40 p-2.5">
      <Avatar className="h-9 w-9 border border-border">
        <AvatarImage src={user?.avatar_url} alt="" />
        <AvatarFallback className="bg-primary/15 text-xs text-primary">{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-foreground">{user?.full_name || "Aventureiro"}</p>
        <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
      </div>
      <button
        type="button"
        onClick={() => logout()}
        aria-label="Sair"
        className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}

export function AppShell({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <div className="pointer-events-none fixed inset-x-0 top-0 h-[420px] bg-[radial-gradient(60%_100%_at_50%_0%,hsl(var(--primary)/0.10),transparent_70%)]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-[1600px]">
        <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col border-r border-border/60 bg-sidebar/70 px-4 py-6 backdrop-blur lg:flex">
          <div className="px-1">
            <Brand />
          </div>
          <div className="my-6 h-px bg-gradient-to-r from-primary/30 via-border to-transparent" />
          <NavLinks />
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="eyebrow">tema</span>
              <ThemeToggle />
            </div>
            <UserBlock />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/85 px-4 py-3 backdrop-blur lg:hidden">
            <Brand />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="Abrir menu"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-border/70 text-muted-foreground"
              >
                <Menu className="h-4 w-4" />
              </button>
            </div>
          </header>

          {mobileOpen && (
            <div className="fixed inset-0 z-50 lg:hidden">
              <div
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={() => setMobileOpen(false)}
              />
              <div className="absolute left-0 top-0 flex h-full w-[280px] flex-col border-r border-border bg-sidebar px-4 py-6">
                <div className="flex items-start justify-between">
                  <Brand />
                  <button
                    type="button"
                    onClick={() => setMobileOpen(false)}
                    aria-label="Fechar menu"
                    className="rounded-lg p-1.5 text-muted-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="my-5 h-px bg-border" />
                <NavLinks onNavigate={() => setMobileOpen(false)} />
                <div className="mt-4">
                  <UserBlock />
                </div>
              </div>
            </div>
          )}

          <main className="mx-auto w-full max-w-[1320px] flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-10">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}