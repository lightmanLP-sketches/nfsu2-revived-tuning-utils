// Keeps the point under the cursor fixed when the replay's track view zooms.
export interface ZoomPoint {
  x: number;
  y: number;
}

/** New pan for a zoom factor when the world point under `anchor` has to stay there. */
export function panForZoom(pan: ZoomPoint, centre: ZoomPoint, anchor: ZoomPoint, factor: number): ZoomPoint {
  const originX = centre.x + pan.x;
  const originY = centre.y + pan.y;
  return {
    x: anchor.x - (anchor.x - originX) * factor - centre.x,
    y: anchor.y - (anchor.y - originY) * factor - centre.y,
  };
}
