import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import type { AuthGateway } from "../src/index";
import { createMemorySessionStore, createMockAuthGateway } from "../src/mock/index";
import { AuthGatewayProvider, MissingAuthGatewayError, useAuthGateway } from "../src/react/index";

/** Shows the mode of the gateway it finds, to prove which one it got. */
function Mode(): React.JSX.Element {
  return <p>{useAuthGateway().mode}</p>;
}

describe("AuthGatewayProvider", () => {
  it("gives its gateway to the screens below it, on the server too", () => {
    const gateway: AuthGateway = createMockAuthGateway({ sessionStore: createMemorySessionStore() });

    expect(
      renderToStaticMarkup(
        <AuthGatewayProvider gateway={gateway}>
          <Mode />
        </AuthGatewayProvider>,
      ),
    ).toBe("<p>mock</p>");
  });

  it("names the missing provider when there is none", () => {
    expect(() => renderToStaticMarkup(<Mode />)).toThrow(MissingAuthGatewayError);
    expect(() => renderToStaticMarkup(<Mode />)).toThrow("useAuthGateway needs an AuthGatewayProvider above it");
  });
});
