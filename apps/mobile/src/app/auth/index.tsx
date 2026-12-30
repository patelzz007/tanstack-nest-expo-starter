import { Redirect, useLocalSearchParams } from "expo-router";
import type { ReactElement } from "react";

import { AUTH_PATHS } from "../../features/auth/application/access";
import { AuthParamsSchema } from "../../features/auth/forms/auth-params";

/** /auth on its own has no screen: it is where signing in starts, so it opens sign-in with the same `returnTo`. */
export default function AuthIndex(): ReactElement {
  const { returnTo } = AuthParamsSchema.parse(useLocalSearchParams());
  return <Redirect href={{ pathname: AUTH_PATHS.login, params: returnTo === undefined ? {} : { returnTo } }} />;
}
