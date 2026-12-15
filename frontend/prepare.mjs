import {
  cpSync,
  mkdirSync,
  writeFileSync,
  readdirSync,
  readFileSync,
} from "node:fs";
mkdirSync("src", { recursive: true });
for (const path of [
  "components",
  "hooks",
  "lib",
  "routes/_authed",
  "index.css",
])
  cpSync("../src/" + path, "src/" + path, {
    recursive: true,
    filter: (p) => !p.endsWith("/components/auth"),
  });
const pages = [],
  imports = [];
for (const file of readdirSync("src/routes/_authed", {
  recursive: true,
}).filter((f) => f.endsWith(".jsx"))) {
  const path =
    "/" +
    file
      .replace(/(\/|^)index.jsx$/, "")
      .replace(/\.jsx$/, "")
      .replace(/\$(\w+)/g, "[$1]");
  if (file === "tables/$tableId.jsx") continue;
  const name = "route" + pages.length;
  imports.push(
    "import {Route as " + name + '} from "@/routes/_authed/' + file + '"',
  );
  pages.push(JSON.stringify(path) + ":" + name + ".component");
}
writeFileSync(
  "src/screens.js",
  imports.join("\n") + "\nexport default {" + pages.join(",\n") + "}",
);
// Account management is provided by Django. Only keep supported settings.
const settings = "src/routes/_authed/settings/index.jsx";
const source = readFileSync(settings, "utf8");
const start = source.lastIndexOf(
  '<div className="flex flex-wrap',
  source.indexOf("Autenticação em dois fatores"),
);
const end = source.lastIndexOf(
  '<div className="flex flex-wrap',
  source.indexOf("Encerrar sessão"),
);
if (start < 0 || end < start)
  throw Error("Confira a seção de segurança da conta");
writeFileSync(settings, 'import {Security} from "@/lib/AuthContext";\n' + source.slice(0, start) + "<Security/>" + source.slice(end));
const map = "src/routes/_authed/tables/$tableId/vtt.jsx";
writeFileSync(
  map,
  readFileSync(map, "utf8").replace(
    "if (event?.data?.table_id === tableId) ",
    "",
  ),
);
