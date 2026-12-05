/**
 * 蓝图零件的组装（一句话定位：**把求解结果画成能导入 Endfield 蓝图的零件列表**）。
 *
 * 从 FactoryDesigner 拆出来的第三块：纯几何与编号，不碰求解状态。
 * 与求解无关的好处是：导出格式调整不会再碰到求解器，反之亦然。
 */

const PART_FACE = {
  UP: "UP",
  DOWN: "DOWN",
  LEFT: "LEFT",
  RIGHT: "RIGHT",
} as const;

const PART_FUNCTION = {
  INPUT: "INPUT",
  OUTPUT: "OUTPUT",
  RECYCLE: "RECYCLE",
} as const;

function createPart(
  partId: string,
  face: string | null,
  partFunction: string | null = null,
): Record<string, unknown> {
  if (partFunction) {
    const part: Record<string, unknown> = { partId, function: partFunction };
    if (face != null) part.face = face;
    return part;
  }
  return { partId, face };
}

export function buildBranchBlueprint(
  threeWay: number,
  twoWay: number,
  excludeBelt: boolean = false,
): (Record<string, unknown> | null)[][] {
  const totalColumns = 1 + threeWay + twoWay + 1;
  const grid = Array.from({ length: 5 }, () =>
    Array(totalColumns).fill(null),
  ) as (Record<string, unknown> | null)[][];

  // Row 3: Input -> splitters -> thermal bank
  grid[2][0] = createPart("input_source", null, PART_FUNCTION.INPUT);
  let col = 1;

  for (let i = 0; i < threeWay; i += 1) {
    grid[2][col] = createPart("splitter", PART_FACE.RIGHT);
    grid[0][col] = createPart("converger", PART_FACE.LEFT);
    grid[4][col] = createPart("converger", PART_FACE.LEFT);
    if (excludeBelt) {
      grid[1][col] = createPart("converger", PART_FACE.UP);
      grid[3][col] = createPart("converger", PART_FACE.DOWN);
    } else {
      grid[1][col] = createPart("belt", PART_FACE.UP);
      grid[3][col] = createPart("belt", PART_FACE.DOWN);
    }
    col += 1;
  }

  for (let i = 0; i < twoWay; i += 1) {
    grid[2][col] = createPart("splitter", PART_FACE.RIGHT);
    grid[0][col] = createPart("converger", PART_FACE.LEFT);
    if (excludeBelt) {
      grid[1][col] = createPart("converger", PART_FACE.UP);
    } else {
      grid[1][col] = createPart("belt", PART_FACE.UP);
    }
    col += 1;
  }

  grid[2][col] = createPart("thermal_bank", null, PART_FUNCTION.OUTPUT);

  grid[0][0] = createPart("recycle_source", null, PART_FUNCTION.RECYCLE);
  if (grid[4].some((cell) => cell !== null)) {
    grid[4][0] = createPart("recycle_source", null, PART_FUNCTION.RECYCLE);
  }

  if (!excludeBelt) {
    for (let idx = totalColumns - 1; idx >= 0; idx -= 1) {
      if ((grid[0][idx] as Record<string, unknown>)?.partId === "converger") {
        grid[0][idx] = createPart("left_turn_belt", PART_FACE.UP);
        break;
      }
    }
    for (let idx = totalColumns - 1; idx >= 0; idx -= 1) {
      if ((grid[4][idx] as Record<string, unknown>)?.partId === "converger") {
        grid[4][idx] = createPart("right_turn_belt", PART_FACE.DOWN);
        break;
      }
    }
  }

  return grid;
}
