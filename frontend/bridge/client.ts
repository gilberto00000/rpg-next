let csrf = "";
let renewing: Promise<unknown> | undefined;
export async function request(
  path: string,
  method = "GET",
  data?: unknown,
  retry = true,
): Promise<any> {
  if (method !== "GET" && !csrf) csrf = (await request("csrf/")).token;
  const file = data instanceof FormData;
  const r = await fetch("/api/" + path, {
    method,
    headers: {
      "X-CSRFToken": csrf,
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
    subscribe: (callback: () => void) => {
      const timer = setInterval(callback, 5000);
      return () => clearInterval(timer);
    },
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
