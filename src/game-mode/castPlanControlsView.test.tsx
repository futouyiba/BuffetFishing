import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CastInputSurface, DepthBandSelector } from "./castPlanControlsView";

afterEach(cleanup);

describe("cast plan UI interactions", () => {
  it("changes the explicit target depth through the depth-band control", () => {
    const onSelect = vi.fn();
    render(<DepthBandSelector selectedId="surface" recommendedId="surface" onSelect={onSelect} />);

    const choices = screen.getByRole("group", { name: "选择目标水层" });
    expect(within(choices).getByRole("button", { name: "0.5–1.5 米" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(choices).getByRole("button", { name: "4–7 米" }));

    expect(onSelect).toHaveBeenCalledWith("bottom");
  });

  it("routes left-button and wheel input only while manual control owns the water surface", () => {
    const onReel = vi.fn();
    const onRetrieveGear = vi.fn();
    const { rerender } = render(
      <CastInputSurface active onReel={onReel} onRetrieveGear={onRetrieveGear}>
        <span>水面</span>
        <button type="button">地图按钮</button>
        <label>
          <span>遮蔽物</span>
          <input type="checkbox" aria-label="显示遮蔽物" />
        </label>
      </CastInputSurface>
    );

    const surface = screen.getByLabelText("钓点抛投水面");
    fireEvent.mouseDown(surface, { button: 0 });
    fireEvent.wheel(surface, { deltaY: -100 });
    fireEvent.mouseDown(screen.getByRole("button", { name: "地图按钮" }), { button: 0 });
    fireEvent.mouseDown(screen.getByText("遮蔽物"), { button: 0 });
    fireEvent.mouseDown(screen.getByRole("checkbox", { name: "显示遮蔽物" }), { button: 0 });
    fireEvent.wheel(screen.getByText("遮蔽物"), { deltaY: 100 });

    expect(onReel).toHaveBeenCalledTimes(1);
    expect(onRetrieveGear).toHaveBeenCalledWith(-100);
    expect(onRetrieveGear).toHaveBeenCalledTimes(1);

    rerender(
      <CastInputSurface active={false} onReel={onReel} onRetrieveGear={onRetrieveGear}>
        <span>水面</span>
      </CastInputSurface>
    );
    fireEvent.mouseDown(screen.getByLabelText("钓点抛投水面"), { button: 0 });
    fireEvent.wheel(screen.getByLabelText("钓点抛投水面"), { deltaY: 100 });

    expect(onReel).toHaveBeenCalledTimes(1);
    expect(onRetrieveGear).toHaveBeenCalledTimes(1);
  });
});
