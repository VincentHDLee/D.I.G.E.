/**
 * 均匀二进制蓝图摆放复刻（一句话定位：**把有效位串与 24/25 限流器按文档示例
 * 摆成真正的二维格阵）**。
 *
 * 布局依据（Skydoc 镜像及作者提供的视频帧）：
 * - 均匀二进制：有效位串（低位在左，从第一个 1 起，省略左侧无效的低位 0 组）；
 *   同值连续位为一组，组间空 1 列；
 *   每位占「上格 / 中间竖带 / 下格」：0 位=上行分流器+下行汇流器（竖带向下），
 *   1 位=上行汇流器+下行分流器（竖带向上）；0→1 上方 U 形回路 + 下行直带，
 *   1→0 下方 U 形回路 + 上行直带；左 3 格输入带，右 3 格输出/废弃带；
 * - 24/25 阻塞限流器：按文档图的 6×10 格阵复刻（含 conveyor_bridge、四路
 *   converger、底部双 splitter 与 3×3 箱子）；箱子用 overlay 表示；
 * - 只读 `UniformBinaryPlan`，不引用/修改 `FactoryDesigner`、`buildBranchBlueprint`
 *   或震荡求解逻辑；图块全部复用 BlueprintCell 已有 partId（另加两种弯带 id）。
 */

import type { UniformBinaryPlan } from "./uniformBinaryPower";

export interface BinaryBlueprintGroup {
  bit: "0" | "1";
  /** 组内重复位串（例如 "0000"） */
  label: string;
  startCol: number;
  length: number;
  /** 文档把位标签放在对应值那一侧：0 在上、1 在下 */
  labelSide: "top" | "bottom";
}

export interface BinaryBlueprintOverlay {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  kind: "storage_box" | "thermal_pool";
}

export interface BinaryBlueprintGrid {
  columns: number;
  rows: number;
  /** cells[row][col]；null 表示空格 */
  cells: (Record<string, unknown> | null)[][];
  groups: BinaryBlueprintGroup[];
  hasTopLoop: boolean;
  hasBottomLoop: boolean;
  overlays: BinaryBlueprintOverlay[];
}

const INPUT_COLUMNS = 3;
const OUTPUT_COLUMNS = 3;

/**
 * 绝对行号（最终按是否有上/下回路裁掉空行）：
 *   0-1 上回路，2 上行单元，3 竖带，4 下行单元，5-6 下回路。
 */
const TOP_LOOP_ROW = 0;
const TOP_LOOP_SIDE_ROW = 1;
const TOP_ROW = 2;
const MID_ROW = 3;
const BOTTOM_ROW = 4;
const BOTTOM_LOOP_SIDE_ROW = 5;
const BOTTOM_LOOP_ROW = 6;
const ABSOLUTE_ROWS = 7;

const part = (partId: string, face?: string): Record<string, unknown> =>
  face ? { partId, face } : { partId };

const belt = (face: string) => part("belt", face);
const splitter = (face = "RIGHT") => part("splitter", face);
const converger = (face = "RIGHT") => part("converger", face);

function readGroups(bits: string): {
  groups: Omit<BinaryBlueprintGroup, "labelSide">[];
  endCol: number;
} {
  const groups: Omit<BinaryBlueprintGroup, "labelSide">[] = [];
  let col = INPUT_COLUMNS;
  let index = 0;
  while (index < bits.length) {
    let end = index;
    while (end < bits.length && bits[end] === bits[index]) end += 1;
    const length = end - index;
    groups.push({
      bit: bits[index] === "1" ? "1" : "0",
      label: bits.slice(index, end),
      startCol: col,
      length,
    });
    col += length;
    if (end < bits.length) col += 1;
    index = end;
  }
  return { groups, endCol: col };
}

export function buildBinaryBlueprintGrid(
  plan: UniformBinaryPlan,
): BinaryBlueprintGrid {
  // 左侧低位 0 组无效：0 开头时上路没有电池走入，结构从第一个 1 起才有效
  const bits = plan.effectiveLsbBits;
  const { groups: rawGroups, endCol } = readGroups(bits);
  const totalColumns = endCol + OUTPUT_COLUMNS;
  const cells: (Record<string, unknown> | null)[][] = Array.from(
    { length: ABSOLUTE_ROWS },
    () => Array<Record<string, unknown> | null>(totalColumns).fill(null),
  );

  const set = (row: number, col: number, value: Record<string, unknown>) => {
    cells[row][col] = value;
  };

  // 输入带：左侧 3 格横向带（箭头向右）
  for (let col = 0; col < INPUT_COLUMNS; col += 1) {
    set(BOTTOM_ROW, col, belt("LEFT"));
  }

  for (const group of rawGroups) {
    for (let offset = 0; offset < group.length; offset += 1) {
      const col = group.startCol + offset;
      if (group.bit === "0") {
        set(TOP_ROW, col, splitter());
        set(BOTTOM_ROW, col, converger());
        set(MID_ROW, col, belt("DOWN"));
      } else {
        set(TOP_ROW, col, converger());
        set(BOTTOM_ROW, col, splitter());
        set(MID_ROW, col, belt("UP"));
      }
    }
  }

  let hasTopLoop = false;
  let hasBottomLoop = false;
  for (let index = 0; index < rawGroups.length - 1; index += 1) {
    const from = rawGroups[index];
    const to = rawGroups[index + 1];
    const leftCol = from.startCol + from.length - 1;
    const rightCol = to.startCol;
    const gapCol = leftCol + 1;
    if (from.bit === "0" && to.bit === "1") {
      hasTopLoop = true;
      set(TOP_LOOP_ROW, leftCol, part("belt_corner_bottom_right"));
      set(TOP_LOOP_ROW, gapCol, belt("LEFT"));
      set(TOP_LOOP_ROW, rightCol, part("left_turn_belt", "UP"));
      set(TOP_LOOP_SIDE_ROW, leftCol, belt("UP"));
      set(TOP_LOOP_SIDE_ROW, rightCol, belt("DOWN"));
      set(BOTTOM_ROW, gapCol, belt("LEFT"));
    } else if (from.bit === "1" && to.bit === "0") {
      hasBottomLoop = true;
      set(BOTTOM_LOOP_ROW, leftCol, part("belt_corner_top_right"));
      set(BOTTOM_LOOP_ROW, gapCol, belt("LEFT"));
      set(BOTTOM_LOOP_ROW, rightCol, part("right_turn_belt", "DOWN"));
      set(BOTTOM_LOOP_SIDE_ROW, leftCol, belt("DOWN"));
      set(BOTTOM_LOOP_SIDE_ROW, rightCol, belt("UP"));
      set(TOP_ROW, gapCol, belt("LEFT"));
    }
  }

  // 输出（上）/ 废弃（下）带：右侧 3 格
  for (let col = endCol; col < endCol + OUTPUT_COLUMNS; col += 1) {
    set(TOP_ROW, col, belt("LEFT"));
    set(BOTTOM_ROW, col, belt("LEFT"));
  }

  const groups: BinaryBlueprintGroup[] = rawGroups.map((group) => ({
    ...group,
    labelSide: group.bit === "0" ? "top" : "bottom",
  }));

  const rowStart = hasTopLoop ? TOP_LOOP_ROW : TOP_ROW;
  const rowEnd = hasBottomLoop ? BOTTOM_LOOP_ROW : BOTTOM_ROW;
  const trimmedRows = cells
    .slice(rowStart, rowEnd + 1)
    .map((row) => row.slice(0, totalColumns));

  return {
    columns: totalColumns,
    rows: trimmedRows.length,
    cells: trimmedRows,
    groups,
    hasTopLoop,
    hasBottomLoop,
    overlays: [],
  };
}

/**
 * 24/25 阻塞限流器：按文档图（1734×1085）的 6×10 格阵复刻，固定结构。
 * 坐标：行 0..5、列 0..9；箱子占 3×3（行 1..3，列 5..7）。
 */
export function buildLimiter245BlueprintGrid(): BinaryBlueprintGrid {
  const rows = 6;
  const columns = 10;
  const cells: (Record<string, unknown> | null)[][] = Array.from(
    { length: rows },
    () => Array<Record<string, unknown> | null>(columns).fill(null),
  );
  const set = (row: number, col: number, value: Record<string, unknown>) => {
    cells[row][col] = value;
  };

  // 特殊元件与分流/汇流器
  set(1, 1, part("conveyor_bridge", "RIGHT"));
  set(1, 2, splitter());
  set(2, 8, splitter());
  for (let col = 1; col <= 4; col += 1) set(3, col, converger());
  set(5, 2, splitter("LEFT"));
  set(5, 3, splitter("LEFT"));

  // 上方回路
  set(0, 1, part("belt_corner_bottom_right"));
  for (let col = 2; col <= 7; col += 1) set(0, col, belt("RIGHT"));
  set(0, 8, part("left_turn_belt", "UP"));

  // 输入与 16/25 直带
  set(1, 0, belt("LEFT"));
  set(1, 3, belt("LEFT"));
  set(1, 4, belt("LEFT"));
  // 上方回路右侧下行（接右侧 splitter）
  set(1, 8, belt("UP"));
  // 8/25 弯带（从上方 splitter 向下汇入）
  set(2, 1, belt("DOWN"));
  set(2, 2, part("belt_corner_top_right"));
  set(2, 3, belt("LEFT"));
  set(2, 4, part("left_turn_belt", "UP"));
  // 右侧输出
  set(2, 9, belt("LEFT"));
  // 两侧的竖向 / 下方回路
  set(3, 8, part("left_turn_belt", "UP"));
  set(4, 1, belt("UP"));
  set(4, 2, belt("UP"));
  set(4, 3, belt("UP"));
  set(4, 8, belt("DOWN"));
  set(5, 1, part("belt_corner_top_right"));
  for (let col = 4; col <= 7; col += 1) set(5, col, belt("RIGHT"));
  set(5, 8, part("right_turn_belt", "DOWN"));

  return {
    columns,
    rows,
    cells,
    groups: [],
    hasTopLoop: false,
    hasBottomLoop: false,
    overlays: [
      {
        row: 1,
        col: 5,
        rowSpan: 3,
        colSpan: 3,
        kind: "storage_box",
      },
    ],
  };
}

/**
 * 1/3 分流与热池相位对齐图示：按文档的 111 组 + 1/3 + 2 个热能池局部复刻。
 * 8×8 格阵；两个热能池为 2×2 overlay（行 0..1，列 3..4 与 6..7）。
 */
export function buildThirdSplitBlueprintGrid(): BinaryBlueprintGrid {
  const rows = 8;
  const columns = 8;
  const cells: (Record<string, unknown> | null)[][] = Array.from(
    { length: rows },
    () => Array<Record<string, unknown> | null>(columns).fill(null),
  );
  const set = (row: number, col: number, value: Record<string, unknown>) => {
    cells[row][col] = value;
  };

  // 左侧 111 组：上 converger、下 splitter，竖带向上
  for (let col = 1; col <= 3; col += 1) {
    set(2, col, converger());
    set(3, col, belt("UP"));
    set(4, col, splitter());
  }
  // 右侧 1/3 与回流节点
  set(1, 5, splitter("UP"));
  set(2, 5, splitter());
  set(4, 5, converger("DOWN"));

  // 顶行连接与右侧回路
  set(2, 4, belt("LEFT"));
  set(2, 6, part("left_turn_belt", "UP"));
  set(3, 5, belt("DOWN"));
  set(3, 6, belt("DOWN"));
  // 输入、下方回路与废弃长带
  set(4, 0, belt("LEFT"));
  set(4, 4, part("belt_corner_bottom_right"));
  set(4, 6, part("right_turn_belt", "DOWN"));
  set(5, 3, belt("DOWN"));
  set(5, 4, belt("UP"));
  set(5, 5, belt("DOWN"));
  set(6, 3, part("belt_corner_top_right"));
  set(6, 4, part("right_turn_belt", "DOWN"));
  set(6, 5, belt("DOWN"));
  set(7, 5, belt("DOWN"));

  return {
    columns,
    rows,
    cells,
    groups: [],
    hasTopLoop: false,
    hasBottomLoop: false,
    overlays: [
      { row: 0, col: 3, rowSpan: 2, colSpan: 2, kind: "thermal_pool" },
      { row: 0, col: 6, rowSpan: 2, colSpan: 2, kind: "thermal_pool" },
    ],
  };
}

/**
 * 4n 卡 1s 替代结构图示：按文档四卡一结构复刻（3 行 × 7 列）。
 * 输入 → splitter → 3 格直带 → converger → 输出；上方 conveyor_bridge 经竖带接 splitter。
 * n=3 时 4n/(4n+0.5)=12/12.5=24/25，可替代 24/25 阻塞限流器。
 */
export function buildFourNCardBlueprintGrid(): BinaryBlueprintGrid {
  const rows = 3;
  const columns = 7;
  const cells: (Record<string, unknown> | null)[][] = Array.from(
    { length: rows },
    () => Array<Record<string, unknown> | null>(columns).fill(null),
  );
  const set = (row: number, col: number, value: Record<string, unknown>) => {
    cells[row][col] = value;
  };

  set(0, 1, part("conveyor_bridge", "RIGHT"));
  set(1, 1, belt("UP"));
  set(2, 0, belt("LEFT"));
  set(2, 1, splitter());
  for (let col = 2; col <= 4; col += 1) set(2, col, belt("LEFT"));
  set(2, 5, converger());
  set(2, 6, belt("LEFT"));

  return {
    columns,
    rows,
    cells,
    groups: [],
    hasTopLoop: false,
    hasBottomLoop: false,
    overlays: [],
  };
}
