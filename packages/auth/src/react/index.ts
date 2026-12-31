// @repo/auth/react: the React context that carries the app's gateway to its auth screens. It needs React only, so web,
// admin and the phone share it.
export {
  AuthGatewayProvider,
  type AuthGatewayProviderProps,
  MissingAuthGatewayError,
  useAuthGateway,
} from "./auth-gateway-provider";
