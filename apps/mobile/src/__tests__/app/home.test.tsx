import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";

import { currentServer, currentStorage, setConnected } from "../../../test/fake-phone";
import { renderApp } from "../../../test/render-app";

/** Presses a button by its name. */
async function press(name: string): Promise<void> {
  await fireEvent.press(screen.getByRole("button", { name }));
}

/** Presses the button that clears, in the question it opened. */
async function confirmClear(): Promise<void> {
  await fireEvent.press(within(screen.getByTestId("clear-data-dialog")).getByRole("button", { name: "Clear local data" }));
}

describe("the API's health", () => {
  it("says that the API is up, and for how long", async () => {
    await renderApp("/");
    expect(screen.getByText("Checking…")).toBeOnTheScreen();

    expect(await screen.findByText("The API has been up for 3 minutes.")).toBeOnTheScreen();
    currentServer().uptime = 7200;
    await press("Check again");

    expect(await screen.findByText("The API has been up for 2 hours.")).toBeOnTheScreen();
  });

  it("does not show the stored answer of an earlier visit as the state of now", async () => {
    await renderApp("/");
    await screen.findByText("Running");
    await waitFor((): void => expect(currentStorage().text).toContain("uptime"));
    await screen.unmount();
    // The API does not answer this time, so all there is to show is what was stored.
    currentServer().handler = (): Promise<Response> => new Promise<Response>((): void => undefined);

    await renderApp("/");
    await act(async (): Promise<void> => void (await jest.advanceTimersByTimeAsync(1000)));

    expect(screen.getByText("Checking…")).toBeOnTheScreen();
    expect(screen.queryByText("Running")).toBeNull();
  });

  it("says that the API does not answer", async () => {
    currentServer().reachable = false;

    await renderApp("/");

    await waitFor((): void => expect(screen.getByText("Not reachable")).toBeOnTheScreen(), { timeout: 20_000 });
  });

  it("cannot say anything while offline", async () => {
    setConnected(false);

    await renderApp("/");

    expect(await screen.findByText("You are offline, so the API cannot be checked.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  });
});

describe("the data on the phone", () => {
  it("is cleared after a question", async () => {
    await renderApp("/");
    await screen.findByText("Running");
    await waitFor((): void => expect(currentStorage().text).not.toBe(""));

    await press("Clear local data");
    expect(screen.getByText("Clear the data on this phone?")).toBeOnTheScreen();
    await press("Keep my data");
    expect(screen.queryByText("Clear the data on this phone?")).toBeNull();

    await press("Clear local data");
    await confirmClear();

    expect(await screen.findByText("The data on this phone was cleared.")).toBeOnTheScreen();
    expect(await screen.findByText("Running")).toBeOnTheScreen();
  });

  it("warns that waiting changes would be lost, and then never sends them", async () => {
    await renderApp("/");
    await press("Todos");
    await fireEvent.press(await screen.findByRole("checkbox", { name: "Call Ann", checked: false }));
    await waitFor((): void => expect(currentServer().log.some((line): boolean => line.startsWith("PATCH"))).toBe(true));
    await act(async (): Promise<void> => setConnected(false));
    await fireEvent.press(screen.getByRole("checkbox", { name: "Buy oats" }));
    await screen.findByText(/1 change will be sent/u);
    await press("Back");

    await press("Clear local data");
    expect(screen.getByText("Lose 1 unsent change?")).toBeOnTheScreen();
    await confirmClear();
    await screen.findByText("The data on this phone was cleared.");
    await act(async (): Promise<void> => setConnected(true));

    expect(await screen.findByText("Running")).toBeOnTheScreen();
    expect(currentServer().log.filter((line): boolean => line.startsWith("PATCH"))).toHaveLength(1);
  });

  it("says when the storage refuses", async () => {
    await renderApp("/");
    await screen.findByText("Running");
    jest.spyOn(currentStorage(), "removeItem").mockRejectedValue(new Error("Locked"));

    await press("Clear local data");
    await confirmClear();

    expect(await screen.findByText("The phone's storage could not be cleared. Try again.")).toBeOnTheScreen();
  });
});
