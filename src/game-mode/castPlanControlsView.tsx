import type { ReactNode } from "react";
import { DEPTH_BANDS, type DepthBandId } from "./castPlanControls";

interface DepthBandSelectorProps {
  selectedId: DepthBandId;
  recommendedId: DepthBandId;
  onSelect(id: DepthBandId): void;
}

export function DepthBandSelector({ selectedId, recommendedId, onSelect }: DepthBandSelectorProps) {
  const selectedBand = DEPTH_BANDS.find((band) => band.id === selectedId) ?? DEPTH_BANDS[1];
  const recommendedBand = DEPTH_BANDS.find((band) => band.id === recommendedId) ?? DEPTH_BANDS[1];
  return (
    <>
      <strong>{selectedBand.label}</strong>
      <div className="depth-band-options" role="group" aria-label="选择目标水层">
        {DEPTH_BANDS.map((band) => (
          <button
            type="button"
            key={band.id}
            className={selectedBand.id === band.id ? "active" : ""}
            onClick={() => onSelect(band.id)}
            aria-pressed={selectedBand.id === band.id}
            title={band.description}
          >
            {band.label}
          </button>
        ))}
      </div>
      <small>钓点推荐 {recommendedBand.label}；你的选择会随本竿方案冻结</small>
    </>
  );
}

interface CastInputSurfaceProps {
  active: boolean;
  children: ReactNode;
  onReel(): void;
  onRetrieveGear(deltaY: number): void;
}

const INTERACTIVE_CONTROL_SELECTOR = [
  "button",
  "input",
  "label",
  "select",
  "textarea",
  "a[href]",
  "[role='button']",
  "[role='checkbox']",
  "[role='switch']",
  "[contenteditable='true']"
].join(",");

function isInteractiveControl(target: EventTarget | null) {
  return target instanceof Element && target.closest(INTERACTIVE_CONTROL_SELECTOR) !== null;
}

export function CastInputSurface({ active, children, onReel, onRetrieveGear }: CastInputSurfaceProps) {
  return (
    <div
      className="water-map-frame"
      aria-label="钓点抛投水面"
      onMouseDown={(event) => {
        if (!active || event.button !== 0) return;
        if (isInteractiveControl(event.target)) return;
        onReel();
      }}
      onWheel={(event) => {
        if (active && !isInteractiveControl(event.target)) onRetrieveGear(event.deltaY);
      }}
    >
      {children}
    </div>
  );
}
