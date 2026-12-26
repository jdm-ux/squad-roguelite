import type { TileMap } from '../../core/tilemap';
import { colors } from '../../theme';

export type Point = { x: number; y: number };
/** Paints the part of the map inside a box. The canvas is already moved and scaled to map coordinates. */
export type FloorPainter = (g: CanvasRenderingContext2D, map: TileMap, centers: readonly Point[], box: { x0: number; y0: number; x1: number; y1: number }) => void;

/** Does this solid tile touch any floor? Only those are worth drawing. */
export function isEdge(map: TileMap, c: number, r: number): boolean {
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!map.isSolid(c + i, r + j)) return true;
  return false;
}

export const paintPlain: FloorPainter = (g, map, _centers, box) => {
  const t = map.tile;
  g.fillStyle = colors.void;
  g.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  for (let r = Math.floor(box.y0 / t); r * t < box.y1; r++) {
    for (let c = Math.floor(box.x0 / t); c * t < box.x1; c++) {
      if (!map.isSolid(c, r)) {
        g.fillStyle = ((c >> 1) + (r >> 1)) % 2 ? colors.floorA : colors.floorB;
        g.fillRect(c * t, r * t, t, t);
      } else if (isEdge(map, c, r)) {
        g.fillStyle = colors.wall;
        g.fillRect(c * t, r * t, t, t);
        g.fillStyle = colors.wallTop;
        g.fillRect(c * t + 3, r * t + 3, t - 6, t - 6);
      }
    }
  }
};
