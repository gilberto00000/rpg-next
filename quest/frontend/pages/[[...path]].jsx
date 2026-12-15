import { useRouter } from "next/router";
import screens from "@/screens";
import { Nested } from "../bridge/router";
import { Session } from "../bridge/session";
import { AppShell } from "@/components/layout/AppShell";
import { Route } from "@/routes/_authed/tables/$tableId";
export default function Page() {
  const router = useRouter();
  const [section, id, tab] = router.query.path || [];
  const table = section === "tables" && id;
  const path = table
    ? "/tables/[tableId]" + (tab ? "/" + tab : "")
    : section === "characters" && id && id !== "new"
      ? "/characters/[characterId]"
      : router.asPath.split("?")[0];
  const Screen =
    screens[
      ["/login", "/register", "/forgot-password", "/reset-password"].includes(
        path,
      )
        ? "/"
        : path
    ];
  const Layout = Route.component;
  if (!router.isReady) return null;
  const view = Screen && (
    <div key={router.asPath.split("?")[0]} className="quest-view">
      <Screen />
    </div>
  );
  return (
    <Session>
      <AppShell>
        {!Screen ? (
          "Página não encontrada"
        ) : table ? (
          <Nested.Provider value={view}>
            <Layout />
          </Nested.Provider>
        ) : (
          view
        )}
      </AppShell>
    </Session>
  );
}
