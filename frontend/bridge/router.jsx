import NextLink from "next/link";
import { useRouter } from "next/router";
import { createContext, useContext } from "react";
export const Nested = createContext(null);
export const Outlet = () => useContext(Nested);
const url = ({ to, params, search }) =>
  to.replace(/\$(\w+)/g, (_, key) => encodeURIComponent(params[key])) +
  (search ? "?" + new URLSearchParams(search) : "");
export function Link({ to, params, search, ...props }) {
  return <NextLink href={url({ to, params, search })} {...props} />;
}
export function useNavigate() {
  const router = useRouter();
  return (options) => router.push(url(options));
}
export function useLocation() {
  return { pathname: useRouter().asPath.split("?")[0] };
}
function useParams() {
  const q = useRouter().query;
  return { ...q, tableId: q.path?.[1], characterId: q.path?.[1] };
}
export const createFileRoute = () => (config) => ({
  ...config,
  useParams,
  useSearch: useParams,
});
