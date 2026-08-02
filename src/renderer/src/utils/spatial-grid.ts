import { IplInstanceData } from '@sanmap/shared';

export class SpatialGrid {
  private cellSize: number;
  private grid: Map<string, IplInstanceData[]>;

  constructor(cellSize = 250) {
    this.cellSize = cellSize;
    this.grid = new Map<string, IplInstanceData[]>();
  }

  private getCellKey(x: number, y: number): string {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx}:${cy}`;
  }

  public clear(): void {
    this.grid.clear();
  }

  public insert(inst: IplInstanceData): void {
    const key = this.getCellKey(inst.position.x, inst.position.y);
    if (!this.grid.has(key)) {
      this.grid.set(key, []);
    }
    this.grid.get(key)!.push(inst);
  }

  public insertBatch(instances: IplInstanceData[]): void {
    for (const inst of instances) {
      this.insert(inst);
    }
  }

  /**
   * Queries all IPL instances within a given radius around (centerX, centerY).
   */
  public queryRadius(centerX: number, centerY: number, radiusMeters: number): IplInstanceData[] {
    const minCx = Math.floor((centerX - radiusMeters) / this.cellSize);
    const maxCx = Math.floor((centerX + radiusMeters) / this.cellSize);
    const minCy = Math.floor((centerY - radiusMeters) / this.cellSize);
    const maxCy = Math.floor((centerY + radiusMeters) / this.cellSize);

    const radiusSq = radiusMeters * radiusMeters;
    const results: IplInstanceData[] = [];

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = `${cx}:${cy}`;
        const cellInstances = this.grid.get(key);
        if (!cellInstances) continue;

        for (const inst of cellInstances) {
          const dx = inst.position.x - centerX;
          const dy = inst.position.y - centerY;
          if (dx * dx + dy * dy <= radiusSq) {
            results.push(inst);
          }
        }
      }
    }

    return results;
  }
}
