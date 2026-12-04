import { storageKey } from "../basePath";

export default function authHeader() {
  const user = JSON.parse(localStorage.getItem(storageKey("user")));

  if (user && user.accessToken) {
    return { Authorization: "Bearer " + user.accessToken };
  } else {
    return {};
  }
}
