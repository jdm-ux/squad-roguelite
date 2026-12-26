/**
 * Spatial grid rebuilt by counting sort. After build(), the ids in cell c are
 * items[cellStart[c]] .. items[cellStart[c + 1] - 1]. Nothing is allocated per build.
 */
export class Grid {
  readonly cols: number;
  readonly rows: number;
  readonly cellStart: Int32Array;
  readonly items: Int32Array;
  private readonly cellOf: Int32Array;

  constructor(width: number, height: number, readonly cell: number, capacity: number) {
    this.cols = Math.max(1, Math.ceil(width / cell));
    this.rows = Math.max(1, Math.ceil(height / cell));
    this.cellStart = new Int32Array(this.cols * this.rows + 1);
    this.items = new Int32Array(capacity);
    this.cellOf = new Int32Array(capacity);
  }

  col(x: number): number {
    const c = Math.floor(x / this.cell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  row(y: number): number {
    const r = Math.floor(y / this.cell);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  build(ids: Int32Array, count: number, xs: Float32Array, ys: Float32Array): void {
    const { cellStart, items, cellOf, cols } = this;
    cellStart.fill(0);
    for (let i = 0; i < count; i++) {
      const id = ids[i]!;
      const c = this.row(ys[id]!) * cols + this.col(xs[id]!);
      cellOf[i] = c;
      cellStart[c]!++;
    }
    let sum = 0;
    for (let c = 0; c < cellStart.length; c++) {
      sum += cellStart[c]!;
      cellStart[c] = sum; // end of cell c; the backwards fill below moves it to the start
    }
    for (let i = count - 1; i >= 0; i--) {
      const c = cellOf[i]!;
      items[--cellStart[c]!] = ids[i]!;
    }
  }
}
