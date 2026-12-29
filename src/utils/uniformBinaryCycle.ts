import { CONSTANTS } from "./constants";

export interface UniformBinaryCycle {
  periodSeconds: number;
  cellsPerPeriod: number;
  phaseCount: number;
  /** 各初相的稳态储能极差。未裁剪到电网容量，便于识别真实缺口。 */
  bestSwingJ: number;
  worstSwingJ: number;
  /** 无等待点火时，所有初相中的最大同时燃烧数。 */
  peakBurning: number;
}

function gcd(a: number, b: number) {
  while (b) [a, b] = [b, a % b];
  return a;
}

/**
 * 仓库满带每格 2 秒。理想 24/25 限流器每 25 格空一格，二进制累加器
 * 每来一件加 x，每第三次进位点火。两级计数合并后模数为 3 × 2^k。
 * 这里模拟对齐后的稳态时序，不模拟物流优先级、回仓阻塞或冷启动。
 */
export function measureUniformBinaryCycle(
  x: number,
  bits: number,
  fuel: { power: number; burnTime: number },
): UniformBinaryCycle {
  const interval = CONSTANTS.BELT_INTERVAL;
  const burnTime = fuel.burnTime;
  // 标准燃料的燃烧时长是 2 s 格位的整数倍；自定义燃料可能不是。
  // 用 2 s 与燃烧时长的最大公约数做细分时间步，保证事件与熄火都落在 tick 边界。
  const tick = gcd(interval, burnTime);
  const slotTicks = interval / tick;
  const burnTicks = burnTime / tick;
  const modulus = 3 * 2 ** bits;
  const common = gcd(x, modulus);
  const step = x / common;
  const size = modulus / common;
  // 每过一组 25 格，状态平移 24 × step。平移轨道内的初相只差周期起点。
  // 约分后 step 与 size 互质，最多 24 条不同轨道，每条只需检查一次。
  const phaseCount = gcd(24, size);
  const groups = size / phaseCount;
  const slots = 25 * groups;
  const cellsPerPeriod = (24 * step) / phaseCount;
  const netW = (cellsPerPeriod * fuel.power * burnTime) / (slots * interval);
  const history = new Uint8Array(burnTicks);
  let bestSwingJ = Infinity;
  let worstSwingJ = 0;
  let peakBurning = 0;
  const totalTicks = slots * slotTicks + burnTicks;
  for (let phase = 0; phase < phaseCount; phase++) {
    let accumulator = phase;
    let burning = 0;
    let energy = 0;
    let low = 0;
    let high = 0;
    history.fill(0);
    // 先填满一个燃烧窗口，再积分整周期，包含上一周期延续的燃烧。
    // 每个事件恰好落在 tick 边界，tick 内斜率恒定，极值一定在边界。
    for (let t = 0; t < totalTicks; t++) {
      let lit = 0;
      if (t % slotTicks === 0) {
        const slot = t / slotTicks;
        if (slot % 25 !== 24) accumulator += step;
        lit = accumulator >= size ? 1 : 0;
        if (lit) accumulator -= size;
      }
      const head = t % burnTicks;
      burning += lit - history[head];
      history[head] = lit;
      if (t < burnTicks) continue;
      peakBurning = Math.max(peakBurning, burning);
      energy += tick * (burning * fuel.power - netW);
      low = Math.min(low, energy);
      high = Math.max(high, energy);
    }
    bestSwingJ = Math.min(bestSwingJ, high - low);
    worstSwingJ = Math.max(worstSwingJ, high - low);
  }
  return {
    periodSeconds: slots * interval,
    cellsPerPeriod,
    phaseCount,
    bestSwingJ,
    worstSwingJ,
    peakBurning,
  };
}
