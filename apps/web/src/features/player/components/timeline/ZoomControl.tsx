import { ZOOM_LEVELS } from "../../lib/zoom";

export function ZoomControl({
  zoomIndex,
  onZoomIn,
  onZoomOut,
}: {
  zoomIndex: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
}) {
  const zoom = ZOOM_LEVELS[zoomIndex];

  return (
    <div className="stepper zoom-control">
      <button className="stepper-btn" disabled={zoomIndex === 0} onClick={onZoomOut} title="Zoom out">
        &minus;
      </button>
      <span className="stepper-value">{zoom}x</span>
      <button
        className="stepper-btn"
        disabled={zoomIndex === ZOOM_LEVELS.length - 1}
        onClick={onZoomIn}
        title="Zoom in"
      >
        +
      </button>
    </div>
  );
}
