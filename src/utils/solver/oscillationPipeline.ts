/**
 * 震荡候选的整条流水线（一句话定位：**"常驻直达 + 单燃料震荡 + 混合震荡"汇总成最终候选集**）。
 *
 * 从 FactoryDesigner 拆出的最后一块：它不再实现任何算法，只负责把已拆出的模块串起来——
 * 按发电方式选择要跑哪几类候选、按签名去重、再把每个震荡方案组装成 SolutionResult。
 *
 * 按显式宿主接口改写：原来靠 `this.xxx` 读十九个成员（含六个方法），现在全部写在接口里。
 */

import type {
  BasePowerDetails,
  CalcParams,
  SolutionResult,
} from "../../types/calc";
import type { Fuel } from "../constants";
import { CONSTANTS } from "../constants";
import { resolveMeanBranchInterval } from "../inputRate";
import type { OscillatingSolutionInput } from "../simulation/solutionOutput";
import {
  buildSolutionOutput,
  buildUnifiedBOM,
} from "../simulation/solutionOutput";

export interface PipelineHost {
  targetPower: number;
  maxWaste: number;
  batteryCapacity: number;
  inputInterval: number;
  inputSource: { id: string };
  excludeBelt: boolean;
  autoPlanBasePools: boolean | undefined;
  manualBaseLines: unknown[];
  multiFuelMode: CalcParams["multiFuelMode"];
  primaryFuel: Fuel;
  secondaryFuel: Fuel | null;
  fuelOverrides: CalcParams["fuelOverrides"];
  poolFuelStats: Map<
    string,
    {
      bandCount: number;
      bandWatt: number;
      oscRatePerMin: number;
      oscWatt: number;
    }
  >;
  calculateBasePower: () => {
    generators: number;
    totalPower: number;
    belts: number;
    baseDetails: BasePowerDetails;
    baseFuelPerSec: number;
  };
  getDirectBaseConfigs: () => Array<{
    generators: number;
    totalPower: number;
    belts: number;
  }>;
  calculateOscillatingPlans: (
    fuel: Fuel,
    baseConfig: { totalPower: number },
    isPrimary: boolean,
  ) => OscillatingSolutionInput[];
  calculateMixedOscillatingPlans: (baseConfig: {
    totalPower: number;
  }) => OscillatingSolutionInput[];
  buildSolutionSignature: (solution: OscillatingSolutionInput) => string;
  applyPoolSimulation: (
    out: SolutionResult,
    baseTotalPower: number,
  ) => SolutionResult | null;
}

export function runOscillationPipelines(host: PipelineHost): SolutionResult[] {
  const layered = host.calculateBasePower();
  const baseConfig = {
    generators: layered.generators,
    totalPower: layered.totalPower,
    belts: layered.belts,
  };
  const layeredBaseDetails = layered.baseDetails;
  const layeredBaseFuelPerSec = layered.baseFuelPerSec;

  // 纯常驻直达方案：仍用旧 _getDirectBaseConfigs（主燃料满载枚举）。
  // 若用户启用了手动常驻分层，则不再混入旧式「仅主燃料」直达枚举，避免双重常驻语义冲突。
  const useLayeredOnly =
    host.manualBaseLines.length > 0 || host.autoPlanBasePools === false;

  const directBaseOutputs = useLayeredOnly
    ? (() => {
        const waste = baseConfig.totalPower - host.targetPower;
        if (waste < 0 || waste > host.maxWaste) return [] as SolutionResult[];
        const fuelBOM = buildUnifiedBOM(
          layeredBaseDetails,
          null,
          0,
          host.primaryFuel,
          host.secondaryFuel,
          host.fuelOverrides,
          0,
          null,
          host.inputInterval,
          host.poolFuelStats,
        );
        const out = buildSolutionOutput({
          baseConfig,
          primaryFuel: host.primaryFuel,
          targetPower: host.targetPower,
          inputInterval: host.inputInterval,
          inputSourceId: host.inputSource.id,
          rateLimitPerMin: null,
          isRateLimited: false,
          excludeBelt: host.excludeBelt,
          batteryCapacity: host.batteryCapacity,
          baseFuelPerSec: layeredBaseFuelPerSec,
          solution: null,
          oscillatingFuelPerSec: 0,
          baseDetails: layeredBaseDetails,
          fuelBOM,
        });
        const withPool = host.applyPoolSimulation(out, baseConfig.totalPower);
        return withPool ? [withPool] : [];
      })()
    : host
        .getDirectBaseConfigs()
        .map((directBaseConfig) => {
          const baseFuelPerSec =
            directBaseConfig.generators > 0
              ? directBaseConfig.generators / host.primaryFuel.burnTime
              : 0;
          // 旧路径：用 direct 台数合成简易 baseDetails，保持 BOM 可用
          const autoCount = directBaseConfig.generators;
          const details: BasePowerDetails = {
            corePower: CONSTANTS.BASE_POWER,
            manualLines: [],
            autoBaseCount: autoCount,
            autoBaseFuel: autoCount > 0 ? host.primaryFuel : undefined,
            totalBasePower: directBaseConfig.totalPower,
          };
          const fuelBOM = buildUnifiedBOM(
            details,
            null,
            0,
            host.primaryFuel,
            host.secondaryFuel,
            host.fuelOverrides,
            0,
            null,
            host.inputInterval,
            host.poolFuelStats,
          );
          const out = buildSolutionOutput({
            baseConfig: directBaseConfig,
            primaryFuel: host.primaryFuel,
            targetPower: host.targetPower,
            inputInterval: host.inputInterval,
            inputSourceId: host.inputSource.id,
            rateLimitPerMin: null,
            isRateLimited: false,
            excludeBelt: host.excludeBelt,
            batteryCapacity: host.batteryCapacity,
            baseFuelPerSec,
            solution: null,
            oscillatingFuelPerSec: 0,
            baseDetails: details,
            fuelBOM,
          });
          return host.applyPoolSimulation(out, directBaseConfig.totalPower);
        })
        .filter((item): item is SolutionResult => item !== null);

  const allOscillatingSolutions: OscillatingSolutionInput[] = [];
  if (baseConfig.totalPower < host.targetPower) {
    const mode = host.multiFuelMode ?? "auto";
    const secondary = host.secondaryFuel;
    if (mode === "primaryOnly" || !secondary) {
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(host.primaryFuel, baseConfig, true),
      );
    } else if (mode === "secondaryOnly") {
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(secondary, baseConfig, false),
      );
    } else if (mode === "mixed") {
      allOscillatingSolutions.push(
        ...host.calculateMixedOscillatingPlans(baseConfig),
      );
    } else if (mode === "legacy") {
      // 主+副各自单燃料全枚举，不跑混合
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(host.primaryFuel, baseConfig, true),
      );
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(secondary, baseConfig, false),
      );
    } else {
      // auto（默认）：主 + 副 + 混合联合竞争
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(host.primaryFuel, baseConfig, true),
      );
      allOscillatingSolutions.push(
        ...host.calculateOscillatingPlans(secondary, baseConfig, false),
      );
      allOscillatingSolutions.push(
        ...host.calculateMixedOscillatingPlans(baseConfig),
      );
    }
  }

  const uniqueSolutions: OscillatingSolutionInput[] = [];
  const seenSignatures = new Set<string>();
  for (const solution of allOscillatingSolutions) {
    const signature = host.buildSolutionSignature(solution);
    if (seenSignatures.has(signature)) {
      continue;
    }
    seenSignatures.add(signature);
    uniqueSolutions.push(solution);
  }

  const outputs: SolutionResult[] = [...directBaseOutputs];
  for (const solution of uniqueSolutions) {
    const oscillatingFuelPerSec = solution.branches
      ? solution.branches.reduce(
          (
            sum: number,
            branch: {
              denominator: number;
              branchInterval?: number;
              localDenominator?: number;
              limiterSpeed?: number | null;
              requiresLimiter?: boolean;
            },
          ) =>
            (() => {
              // 平均间隔；缺字段时限流分支用 60/limiterSpeed × localD，不再用 inputInterval × localD
              const branchInterval = resolveMeanBranchInterval(
                branch,
                host.inputInterval,
              );
              if (
                branchInterval === Infinity ||
                branchInterval <= 0 ||
                !Number.isFinite(branchInterval)
              ) {
                return sum;
              }
              return sum + 1 / branchInterval;
            })(),
          0,
        )
      : 0;

    const branchLimits = (solution.branches || [])
      .map((b) => b.limiterSpeed)
      .filter((v): v is number => v != null && Number.isFinite(v));
    const anyLimited = (solution.branches || []).some((b) => b.requiresLimiter);
    const oscAvgPower = (solution.branches || []).reduce(
      (sum, branch) => sum + (branch.power ?? 0),
      0,
    );
    const fuelBOM = buildUnifiedBOM(
      layeredBaseDetails,
      solution.fuel,
      oscillatingFuelPerSec,
      host.primaryFuel,
      host.secondaryFuel,
      host.fuelOverrides,
      oscAvgPower,
      solution.branches,
      host.inputInterval,
      host.poolFuelStats,
    );
    outputs.push(
      buildSolutionOutput({
        baseConfig,
        primaryFuel: host.primaryFuel,
        targetPower: host.targetPower,
        inputInterval: host.inputInterval,
        inputSourceId: host.inputSource.id,
        rateLimitPerMin:
          branchLimits.length === 1
            ? branchLimits[0]
            : anyLimited
              ? (branchLimits[0] ?? null)
              : null,
        isRateLimited: anyLimited,
        excludeBelt: host.excludeBelt,
        batteryCapacity: host.batteryCapacity,
        baseFuelPerSec: layeredBaseFuelPerSec,
        solution,
        oscillatingFuelPerSec,
        baseDetails: layeredBaseDetails,
        fuelBOM,
      }),
    );
  }

  return outputs;
}
