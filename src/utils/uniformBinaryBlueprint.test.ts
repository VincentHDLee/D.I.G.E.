/**
 * 均匀二进制蓝图摆放复刻单测（一句话定位：**钉住文档示例的二维格阵坐标与图块方向**）。
 *
 * 与震荡算法解耦：只调用 uniformBinaryPower + uniformBinaryBlueprint，
 * 不加载 FactoryDesigner / buildBranchBlueprint / BlueprintBranch。
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildBinaryBlueprintGrid,
  buildFourNCardBlueprintGrid,
  buildLimiter245BlueprintGrid,
  buildThirdSplitBlueprintGrid,
} from "./uniformBinaryBlueprint";
import {
  evaluateUniformBinary,
  type UniformBinaryPlan,
} from "./uniformBinaryPower";

const planOf = (targetPower: number, fuelId: string): UniformBinaryPlan => {
  const result = evaluateUniformBinary({ targetPower, fuelId });
  assert.equal(result.status, "ok");
  return result as UniformBinaryPlan;
};

type Cell = Record<string, unknown> | null;
const partId = (cell: Cell) => String(cell?.partId ?? "null");
const face = (cell: Cell) => String(cell?.face ?? "");

describe("buildBinaryBlueprintGrid：文档 5600 W 省略低位 0 后示例", () => {
  const plan = planOf(5600, "wulingMid");
  const grid = buildBinaryBlueprintGrid(plan);
  const at = (row: number, col: number): Cell => grid.cells[row][col];

  it("低位 0 省略后为 111000010，分成 111 / 0000 / 1 / 0 四组，18 列 7 行", () => {
    assert.equal(plan.lsbBits, "000111000010");
    assert.equal(plan.effectiveLsbBits, "111000010");
    assert.equal(grid.columns, 18);
    assert.equal(grid.rows, 7);
    assert.deepEqual(
      grid.groups.map((group) => ({
        label: group.label,
        startCol: group.startCol,
        side: group.labelSide,
      })),
      [
        { label: "111", startCol: 3, side: "bottom" },
        { label: "0000", startCol: 7, side: "top" },
        { label: "1", startCol: 12, side: "bottom" },
        { label: "0", startCol: 14, side: "top" },
      ],
    );
  });

  it("输入/输出带与位模块三格方向符合文档示例", () => {
    for (const col of [0, 1, 2, 15, 16, 17]) {
      assert.equal(partId(at(4, col)), "belt", `row4 col${col}`);
      assert.equal(face(at(4, col)), "LEFT");
    }
    for (const col of [15, 16, 17]) {
      assert.equal(partId(at(2, col)), "belt", `row2 col${col}`);
      assert.equal(face(at(2, col)), "LEFT");
    }
    // 1 位：上汇流、中带向上、下分流
    assert.equal(partId(at(2, 3)), "converger");
    assert.equal(partId(at(3, 3)), "belt");
    assert.equal(face(at(3, 3)), "UP");
    assert.equal(partId(at(4, 3)), "splitter");
    // 0 位：上分流、中带向下、下汇流
    assert.equal(partId(at(2, 7)), "splitter");
    assert.equal(partId(at(3, 7)), "belt");
    assert.equal(face(at(3, 7)), "DOWN");
    assert.equal(partId(at(4, 7)), "converger");
  });

  it("0→1 走上回路、1→0 走下回路，另一行各有直带", () => {
    // 1→0（col 5→7）：下回路
    assert.equal(partId(at(6, 5)), "belt_corner_top_right");
    assert.equal(partId(at(6, 6)), "belt");
    assert.equal(partId(at(6, 7)), "right_turn_belt");
    assert.equal(face(at(5, 5)), "DOWN");
    assert.equal(face(at(5, 7)), "UP");
    assert.equal(partId(at(2, 6)), "belt");
    // 0→1（col 10→12）：上回路
    assert.equal(partId(at(0, 10)), "belt_corner_bottom_right");
    assert.equal(partId(at(0, 11)), "belt");
    assert.equal(partId(at(0, 12)), "left_turn_belt");
    assert.equal(face(at(1, 10)), "UP");
    assert.equal(face(at(1, 12)), "DOWN");
    assert.equal(partId(at(4, 11)), "belt");
  });
});

describe("buildBinaryBlueprintGrid：无回路的单值位串", () => {
  it("13 位全 1 单组只保留中间 3 行，不用上下回路空行", () => {
    const plan = planOf(41155, "wulingHigh");
    assert.equal(plan.lsbBits, "1111111111111");
    const grid = buildBinaryBlueprintGrid(plan);
    assert.equal(grid.rows, 3);
    assert.equal(grid.columns, 3 + 13 + 3);
    assert.equal(grid.hasTopLoop, false);
    assert.equal(grid.hasBottomLoop, false);
    assert.equal(
      grid.groups.map((group) => group.label).join(""),
      "1111111111111",
    );
  });
});

describe("buildLimiter245BlueprintGrid：24/25 阻塞限流器", () => {
  const grid = buildLimiter245BlueprintGrid();
  const at = (row: number, col: number): Cell => grid.cells[row][col];

  it("6×10 格阵与 3×3 箱子 overlay", () => {
    assert.equal(grid.rows, 6);
    assert.equal(grid.columns, 10);
    assert.deepEqual(grid.overlays, [
      {
        row: 1,
        col: 5,
        rowSpan: 3,
        colSpan: 3,
        kind: "storage_box",
      },
    ]);
  });

  it("特殊元件、分流/汇流器与上下回路位置符合文档图", () => {
    assert.equal(partId(at(1, 1)), "conveyor_bridge");
    assert.equal(face(at(1, 1)), "RIGHT");
    assert.equal(partId(at(1, 2)), "splitter");
    assert.equal(partId(at(2, 8)), "splitter");
    for (const col of [1, 2, 3, 4]) {
      assert.equal(partId(at(3, col)), "converger", `row3 col${col}`);
    }
    assert.equal(partId(at(5, 2)), "splitter");
    assert.equal(partId(at(5, 3)), "splitter");
    assert.equal(face(at(5, 2)), "LEFT");
    assert.equal(partId(at(0, 1)), "belt_corner_bottom_right");
    assert.equal(partId(at(0, 8)), "left_turn_belt");
    assert.equal(partId(at(2, 2)), "belt_corner_top_right");
    assert.equal(partId(at(2, 4)), "left_turn_belt");
    assert.equal(partId(at(5, 1)), "belt_corner_top_right");
    assert.equal(partId(at(5, 8)), "right_turn_belt");
  });

  it("输入/输出带与竖向带方向", () => {
    assert.equal(partId(at(1, 0)), "belt");
    assert.equal(face(at(1, 0)), "LEFT");
    assert.equal(partId(at(1, 8)), "belt");
    assert.equal(face(at(1, 8)), "UP");
    assert.equal(partId(at(2, 9)), "belt");
    assert.equal(face(at(2, 9)), "LEFT");
    assert.equal(face(at(4, 1)), "UP");
    assert.equal(face(at(4, 8)), "DOWN");
    for (const col of [4, 5, 6, 7]) {
      assert.equal(partId(at(5, col)), "belt");
      assert.equal(face(at(5, col)), "RIGHT");
    }
  });
});

describe("buildThirdSplitBlueprintGrid：1/3 与热池相位对齐局部", () => {
  const grid = buildThirdSplitBlueprintGrid();
  const at = (row: number, col: number): Cell => grid.cells[row][col];

  it("8×8 格阵、两个 2×2 热能池 overlay 与 111 组", () => {
    assert.equal(grid.rows, 8);
    assert.equal(grid.columns, 8);
    assert.deepEqual(grid.overlays, [
      { row: 0, col: 3, rowSpan: 2, colSpan: 2, kind: "thermal_pool" },
      { row: 0, col: 6, rowSpan: 2, colSpan: 2, kind: "thermal_pool" },
    ]);
    for (const col of [1, 2, 3]) {
      assert.equal(partId(at(2, col)), "converger");
      assert.equal(face(at(3, col)), "UP");
      assert.equal(partId(at(4, col)), "splitter");
    }
    assert.equal(partId(at(2, 5)), "splitter");
    assert.equal(partId(at(4, 5)), "converger");
    assert.equal(face(at(4, 5)), "DOWN");
    assert.equal(partId(at(4, 0)), "belt");
    assert.equal(face(at(4, 0)), "LEFT");
  });
});

describe("buildFourNCardBlueprintGrid：4n 卡 1s 替代结构", () => {
  const grid = buildFourNCardBlueprintGrid();
  const at = (row: number, col: number): Cell => grid.cells[row][col];

  it("3×7 格阵：conveyor_bridge 经竖带接 splitter，3 格直带后接 converger", () => {
    assert.equal(grid.rows, 3);
    assert.equal(grid.columns, 7);
    assert.equal(partId(at(0, 1)), "conveyor_bridge");
    assert.equal(face(at(0, 1)), "RIGHT");
    assert.equal(partId(at(1, 1)), "belt");
    assert.equal(face(at(1, 1)), "UP");
    assert.equal(partId(at(2, 0)), "belt");
    assert.equal(face(at(2, 0)), "LEFT");
    assert.equal(partId(at(2, 1)), "splitter");
    for (const col of [2, 3, 4]) {
      assert.equal(partId(at(2, col)), "belt");
      assert.equal(face(at(2, col)), "LEFT");
    }
    assert.equal(partId(at(2, 5)), "converger");
    assert.equal(partId(at(2, 6)), "belt");
  });
});
