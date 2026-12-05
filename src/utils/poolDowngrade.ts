/**
 * 外层降档：无解时逐步降低自定义池投料量（一句话定位：把「申请量求解 → 无解就降 0.1/分 →
 * 直到有解或降到 0」这段有限重试循环收成一个可注入求解器的纯编排）。
 *
 * 求解器通过回调注入，本模块不导入 FactoryDesigner；预算复用
 * `progressiveSearchBudget` 的共享 deadline 与累计尝试数，不重置独立批次预算。
 *
 * fail-open：池配置解析出错时只按原参数求解一次，poolUsage 为 null。
 */

import type { CalcParams, SolutionResult } from "../types/calc";
import type { SudokuDecisionMatrix } from "../types/matrix";
import { resolveFuel } from "./constants";
import { buildSudokuDecisionMatrix } from "./decisionMatrix";
import { normalizeDeviceLimit, poolPowerForRate } from "./oscBudget";
import { POOL_ADJUST_ATTEMPT_LIMIT } from "./poolAdjustLimits";
import { splitPoolFeedForFuel } from "./poolFeedSplit";
import {
  type PoolPrecheckReport,
  solveWithPoolPrecheck,
} from "./poolPrecheckFilter";
import {
  type ActivePool,
  attachPoolUsage,
  buildPoolUsage,
  type PoolUsage,
} from "./poolUsage";
import {
  createSearchDeadline,
  readSearchBudget,
  type SearchBudgetStopReason,
} from "./progressiveSearchBudget";

/** 每次降档的投料量（个/分） */
export const POOL_DOWNGRADE_STEP = 0.1;
/** 降档最多求解次数（防止超大投料量时求解次数失控） */
export const POOL_DOWNGRADE_MAX_ATTEMPTS = 400;

type PoolCfg = NonNullable<CalcParams["oscPools"]>[number];
type PoolFuel = NonNullable<ReturnType<typeof resolveFuel>>;

export interface PoolDowngradeSolveOutput {
  candidates: SolutionResult[];
  secondaryId?: string | null;
}

export interface PoolDowngradeResult {
  result: SudokuDecisionMatrix;
  report: PoolPrecheckReport | null;
  poolUsage: PoolUsage | null;
  /** 实际求解次数 */
  attempts: number;
  /** 仅预算是终止时给出；正常有解或池已停用的既有返回结构不变 */
  stopReason?: SearchBudgetStopReason;
}

/** 兼容旧降档器：吸附到 0.1 网格再减 0.1，不再截到 1.5/分 */
export function stepDownPoolRate(value: number): number {
  if (!(value > 0)) return 0;
  const tenths = Math.ceil(value * 10 - 1e-6) - 1;
  return Math.max(0, tenths / 10);
}

/** 过滤口径与 FactoryDesigner 构造函数一致；同燃料的多个池各自独立，不合并 */
function collectActivePools(
  params: CalcParams,
  pools: PoolCfg[],
): ActivePool[] {
  const out: ActivePool[] = [];
  pools.forEach((cfg, index) => {
    if (!cfg || cfg.enabled === false) return;
    if (!cfg.fuelId || cfg.fuelId === "none") return;
    const fuel: PoolFuel | undefined = resolveFuel(
      cfg.fuelId,
      params.fuelOverrides,
    );
    if (!fuel) return;
    // 十分位整数口径，与 FactoryDesigner / poolPowerForRate 一致
    const feed = splitPoolFeedForFuel(fuel, cfg.maxPerMin);
    if (!feed.active) return;
    out.push({
      index,
      fuel,
      deviceLimit: normalizeDeviceLimit(cfg.deviceLimit),
      requested: feed.ratePerMin,
    });
  });
  return out;
}

/** 当前投料量下功率最大的池（并列取靠前的）；全部为 0 时返回 −1 */
function pickLargestPool(active: ActivePool[], current: number[]): number {
  let best = -1;
  let bestWatt = -1;
  active.forEach((a, k) => {
    const rate = current[k];
    if (!(rate > 0)) return;
    let watt = 0;
    try {
      watt = poolPowerForRate(a.fuel, rate, {
        deviceLimit: a.deviceLimit,
      }).watt;
    } catch {
      watt = 0;
    }
    if (!Number.isFinite(watt)) watt = 0;
    if (watt > bestWatt) {
      bestWatt = watt;
      best = k;
    }
  });
  return best;
}

/** 把当前降档值写回一份新的参数对象（不改调用方入参） */
function withPoolRates(
  params: CalcParams,
  pools: PoolCfg[],
  active: ActivePool[],
  current: number[],
): CalcParams {
  const next = pools.map((cfg) => (cfg ? { ...cfg } : cfg));
  active.forEach((a, k) => {
    next[a.index] = { ...next[a.index], maxPerMin: current[k] };
  });
  return { ...params, oscPools: next };
}

/** 次数上限作为已发生的求解尝试数计算，包含初次求解。 */
function normalizeDowngradeAttempts(value: unknown): number {
  const numeric = Number(value);
  const requested = Number.isFinite(numeric)
    ? Math.max(1, Math.floor(numeric))
    : POOL_DOWNGRADE_MAX_ATTEMPTS;
  return Math.min(requested, POOL_ADJUST_ATTEMPT_LIMIT);
}

/** 旧路径只创建一次绝对截止点；调用方更早的合法截止点必须胜出。 */
function resolveDowngradeDeadline(options: {
  deadline?: number;
  startedAtEpochMs?: number;
}): number {
  const created = createSearchDeadline(options.startedAtEpochMs ?? Date.now());
  if (options.deadline === undefined) return created;
  if (
    typeof options.deadline !== "number" ||
    !Number.isFinite(options.deadline) ||
    !Number.isSafeInteger(options.deadline)
  ) {
    // 非有限/非整数截止点交给共享判定返回 invalid_budget，不能退回默认 8 秒。
    return Number.NaN;
  }
  if (options.deadline < 0) {
    // 已经过去的纪元时间只返回 deadline，并保持 attempts=0。
    return 0;
  }
  return Math.min(created, options.deadline);
}

/**
 * 外层降档：先按申请量求解；无解时把「当前功率最大的池」降 0.1/分 再求解，
 * 直到有解或所有池降到 0。降到 0 仍无解 → 返回空结果，交给现有诊断弹窗
 * （report 取第一次求解的预检结果，保证诊断仍能给出富余提示）。
 */
export function solveWithPoolDowngrade(
  params: CalcParams,
  solve: (p: CalcParams) => PoolDowngradeSolveOutput,
  options: {
    maxAttempts?: number;
    /** 绝对 epoch 截止点；可与 startedAtEpochMs 同时传入，取更早者。 */
    deadline?: number;
    /** 整轮调用共享的开始 epoch；省略则读取一次 Date.now 创建默认截止点。 */
    startedAtEpochMs?: number;
    /** 测试或宿主可注入时钟；不重置原始绝对截止点。 */
    now?: () => number;
  } = {},
): PoolDowngradeResult {
  const deadline = resolveDowngradeDeadline(options);
  const readBudget = (usedAttempts: number) =>
    readSearchBudget({ usedAttempts, deadline, now: options.now });

  // 截止点已过时，先验参数不调用原求解器。
  const initialBudget = readBudget(0);
  if (!initialBudget.canContinue) {
    return {
      result: buildSudokuDecisionMatrix([], undefined),
      report: null,
      poolUsage: null,
      attempts: 0,
      stopReason: initialBudget.reason,
    };
  }

  const run = (p: CalcParams) => {
    const out = solve(p);
    return solveWithPoolPrecheck(p, out.candidates ?? [], out.secondaryId);
  };

  let pools: PoolCfg[] | null = null;
  let active: ActivePool[] = [];
  try {
    pools = Array.isArray(params.oscPools) ? [...params.oscPools] : null;
    active = pools ? collectActivePools(params, pools) : [];
  } catch {
    pools = null;
    active = [];
  }

  if (!pools || active.length === 0) {
    const once = run(params);
    const poolUsage = pools ? buildPoolUsage(pools, [], [], false) : null;
    if (poolUsage && pools && pools.length > 0) {
      attachPoolUsage(once.result, poolUsage);
    }
    const singleBudget = readBudget(1);
    return {
      ...once,
      poolUsage,
      attempts: 1,
      ...(singleBudget.canContinue ? {} : { stopReason: singleBudget.reason }),
    };
  }

  const poolCfgs: PoolCfg[] = pools;
  const maxAttempts = Math.min(
    normalizeDowngradeAttempts(options.maxAttempts),
    POOL_ADJUST_ATTEMPT_LIMIT,
  );
  const current = active.map((a) => a.requested);
  let attempts = 0;
  let firstReport: PoolPrecheckReport | null = null;
  let exhausted = false;
  let stopReason: SearchBudgetStopReason = null;
  let last: ReturnType<typeof run> | undefined;

  for (;;) {
    const budget = readBudget(attempts);
    if (!budget.canContinue) {
      stopReason = budget.reason;
      break;
    }

    last = run(withPoolRates(params, poolCfgs, active, current));
    attempts += 1;
    if (attempts === 1) firstReport = last.report;

    // 同步求解结束后到下一步开始前：可停止后续尝试，但不得丢掉本次有效结果。
    const nextBudget = readBudget(attempts);
    if (!nextBudget.canContinue) {
      stopReason = nextBudget.reason;
      break;
    }
    if (last.result.solutions.length > 0) break;

    const k = pickLargestPool(active, current);
    if (k < 0) {
      exhausted = true;
      break;
    }
    if (attempts >= maxAttempts) {
      exhausted = true;
      stopReason = "attempt_limit";
      break;
    }
    current[k] = stepDownPoolRate(current[k]);
  }

  if (!last) {
    // 绝不能把未发生的调用包装成真实求解结果；按设计这只应是防御性不变量。
    throw new Error(
      "Unexpected empty downgrade iteration without a solver result",
    );
  }

  const poolUsage = buildPoolUsage(poolCfgs, active, current, exhausted);
  if (exhausted) {
    // 降到 0 仍无解：last.result 本身就是空矩阵；report 用第一次（满额）的预检结果，供诊断弹窗给富余提示
    return {
      result: last.result,
      report: firstReport,
      poolUsage,
      attempts,
      ...(stopReason ? { stopReason } : {}),
    };
  }
  attachPoolUsage(last.result, poolUsage);
  return {
    result: last.result,
    report: last.report,
    poolUsage,
    attempts,
    ...(stopReason ? { stopReason } : {}),
  };
}
