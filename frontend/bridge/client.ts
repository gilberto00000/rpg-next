let csrf = "";
let renewing: Promise<unknown> | undefined;
const revisions=new Map<string,number>()
type Resource={id:string,version:number}
export async function request<T=unknown>(
  path: string,
  method = "GET",
  data?: unknown,
  retry = true,
): Promise<T> {
  if (method !== "GET" && !csrf) csrf = (await request<{token:string}>("csrf/")).token;
  const revision=method==="PATCH"||method==="DELETE"?revisions.get(path):undefined;
  const file = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-CSRFToken": csrf,
      ...(revision!==undefined?{"If-Match":String(revision)}:{}),
      ...(!file && { "Content-Type": "application/json" }),
    },
    body: file ? data : JSON.stringify(data),
  });
  if (r.status === 401 && retry && !["login/", "register/"].includes(path)) {
    renewing ??= request("refresh/", "POST", {}, false).finally(() => {
      renewing = undefined;
    });
    await renewing;
    return request(path, method, data, false);
  }
  const result = await r.json();
  if (!r.ok)
    throw Error(result.detail || Object.values(result).flat().join(" "));
  if(path.startsWith("records/")){
    const root=path.split("/").slice(0,2).join("/")
    for(const row of (Array.isArray(result)?result:[result]) as Resource[]){
      const key=root+"/"+row.id+"/"
      if(row.id&&Number.isInteger(row.version))revisions.set(key,Math.max(row.version,revisions.get(key)||0))
    }
  }
  return result;
}
type Fields = Record<string, unknown>;
function entity(name: string) {
  const root = "records/" + name + "/";
  const filter = (fields: Fields, options = {}) =>
    request(
      root +
        "?" +
        new URLSearchParams({ ...options, filter: JSON.stringify(fields) }),
    );
  return {
    filter,
    list: (options = {}) => filter({}, options),
    get: (id: string) => request(root + id + "/"),
    create: (body: Fields) => request(root, "POST", body),
    update: (id: string, body: Fields) =>
      request(root + id + "/", "PATCH", body),
    delete: (id: string) => request(root + id + "/", "DELETE"),

  };
}
export const base44 = {
  entities: new Proxy({} as Record<string, ReturnType<typeof entity>>, {
    get: (_, name: string) => entity(name),
  }),
  auth: { updateMe: (data: Fields) => request("me/", "PATCH", data) },
  integrations: {
    Core: {
      UploadPublicFile: ({ file }: { file: File }) => {
        const data = new FormData();
        data.append("file", file);
        return request("upload/", "POST", data);
      },
    },
  },
};
