// Support for serving the portal below the site root (e.g. /argosdb).
//
// The base path comes from PUBLIC_URL, which react-scripts sets at build time
// (`PUBLIC_URL=/argosdb npm run build`). For a build at the site root it is
// empty and everything here behaves exactly as before.

export const BASE_PATH = (process.env.PUBLIC_URL || "").replace(/\/+$/, "");

// The current pathname relative to the base path: "/argosdb/builder" -> "/builder".
export function appPathname() {
  const path = global.window.location.pathname;
  if (BASE_PATH && (path === BASE_PATH || path.startsWith(BASE_PATH + "/"))) {
    return path.slice(BASE_PATH.length) || "/";
  }
  return path;
}

// An app path as a full URL path, for plain <a href> links outside the router.
export function withBasePath(path) {
  return BASE_PATH + path;
}

// localStorage key for `name`. Two portals on one origin share localStorage,
// so keys are namespaced by base path. At the site root the key is unchanged
// ("token", "user", ...), which keeps existing logins valid.
export function storageKey(name) {
  return BASE_PATH ? `${BASE_PATH}:${name}` : name;
}
