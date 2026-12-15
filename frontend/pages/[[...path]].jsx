import { useRouter } from "next/router";
import {Live} from "../bridge/Live";
import {useAuth} from "../bridge/session";
import {useTable} from "@/hooks/useTableData";
import World from "../bridge/World";
import screens from "@/screens";
import { Nested } from "../bridge/router";
import { Session } from "../bridge/session";
import { AppShell } from "@/components/layout/AppShell";
import { Route } from "@/routes/_authed/tables/$tableId";
function SocialPanel({id}) {
  const {user}=useAuth()
  return <Live key={id||"account"} user={user} tableId={id||""}/>
}
function WorldPage(){
  const {user}=useAuth()
  const {data:table}=useTable(useRouter().query.path[1])
  return table?<World table={table} user={user} gm={table.created_by_id===user.id}/>:null
}
export default function Page() {
  const router = useRouter();
  const [section, id, tab] = router.query.path || [];
  const table = section === "tables" && id;
  const path = table
    ? "/tables/[tableId]" + (tab ? "/" + tab : "")
    : section === "characters" && id && id !== "new"
      ? "/characters/[characterId]"
      : router.asPath.split("?")[0];
  const Screen = table && tab==="world"?WorldPage:
    screens[
      ["/login", "/register", "/confirm-email", "/forgot-password", "/reset-password"].includes(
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
        <SocialPanel id={table}/>
      </AppShell>
    </Session>
  );
}
