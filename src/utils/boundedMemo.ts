/**
 * 有界备忘（一句话定位：给纯函数记结果，同样的参数再问就直接给答案，且不会把内存吃穿）。
 *
 * 为什么需要：比例供能一次搜索要给几百条候选方案算「池能不能复现、余量够不够」，
 * 分母枚举、设备成本、单支区间、可复现速率在同一次搜索里被反复问同样的参数。
 * 实测 96% 的搜索时间花在这几个纯函数上（见 docs/dev-history/2026-12-04_比例供能_卡顿归因梳理.md）。
 *
 * 为什么有上限：长会话里参数组合会一直增加，无界 Map 会慢慢吃内存；
 * 超过上限按插入顺序淘汰最老的一条，够用且不会失控。
 *
 * 使用约束：只能用于**纯函数**，且调用方不得修改返回的对象。
 */
export interface BoundedMemo<K, V> {
  has(key: K): boolean;
  get(key: K): V | undefined;
  set(key: K, value: V): V;
  clear(): void;
}

export function createBoundedMemo<K, V>(limit: number): BoundedMemo<K, V> {
  const store = new Map<K, V>();
  return {
    has(key: K): boolean {
      return store.has(key);
    },
    get(key: K): V | undefined {
      return store.get(key);
    },
    set(key: K, value: V): V {
      if (store.size >= limit) {
        const oldest = store.keys().next();
        if (!oldest.done) store.delete(oldest.value);
      }
      store.set(key, value);
      return value;
    },
    clear(): void {
      store.clear();
    },
  };
}
