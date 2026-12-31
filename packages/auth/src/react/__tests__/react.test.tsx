import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import { type AuthGateway, createLocalAuthGateway } from "../../index";
import { createMemorySessionStore } from "../../testing";
import { AuthGatewayProvider, MissingAuthGatewayError, useAuthGateway } from "../index";

const GATEWAY: AuthGateway = createLocalAuthGateway({ sessionStore: createMemorySessionStore(), role: "user" });

/** Says whether the gateway it finds is the one given to the provider, to prove which one it got. */
function Found(): React.JSX.Element {
  return <p>{useAuthGateway() === GATEWAY ? "given" : "other"}</p>;
}

describe("AuthGatewayProvider", () => {
  it("gives its gateway to the screens below it, on the server too", () => {
    expect(
      renderToStaticMarkup(
        <AuthGatewayProvider gateway={GATEWAY}>
          <Found />
        </AuthGatewayProvider>,
      ),
    ).toBe("<p>given</p>");
  });

  it("names the missing provider when there is none", () => {
    expect(() => renderToStaticMarkup(<Found />)).toThrow(MissingAuthGatewayError);
    expect(() => renderToStaticMarkup(<Found />)).toThrow("useAuthGateway needs an AuthGatewayProvider above it");
  });
});
