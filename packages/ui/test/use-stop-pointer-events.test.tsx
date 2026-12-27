import { useStopPointerEvents } from "@repo/ui/hooks/use-stop-pointer-events";
import { fireEvent, render, screen } from "@testing-library/react";
import type { JSX } from "react";

describe("useStopPointerEvents", () => {
  it("runs the action without the parent hearing the press or the click", () => {
    const onActivate = vi.fn();
    const onParent = vi.fn();
    function Clear(): JSX.Element {
      const { handlePointerDown, handleClick } = useStopPointerEvents(onActivate);
      return (
        <div onPointerDown={onParent} onClick={onParent}>
          <button type="button" onPointerDown={handlePointerDown} onClick={handleClick}>
            Clear
          </button>
        </div>
      );
    }
    render(<Clear />);

    fireEvent.pointerDown(screen.getByRole("button"));
    const allowed = fireEvent.click(screen.getByRole("button"));

    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onParent).not.toHaveBeenCalled();
    expect(allowed).toBe(false);
  });
});
