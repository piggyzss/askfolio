/**
 * App 版本比大小 (「1.0.10」比「1.0.9」新, 不能按字符串比).
 * 用在最低版本门槛上: 后端 GET /app/config 给出 min_app_version, 手机 App 比自己的版本, 旧了就整屏提示更新.
 * 认不出来的版本号 (空的, 带字母) 一律当成「不旧」: 门槛写错了不能把所有人都挡在外面.
 */

function parts(version: string): number[] | null {
  const nums = version.trim().split(".");
  if (nums.length === 0 || nums.some((n) => !/^\d+$/.test(n))) return null;
  return nums.map(Number);
}

/** current 比 minimum 旧吗 (少的位数按 0 算: 1.2 = 1.2.0) */
export function isOlderVersion(current: string, minimum: string | null | undefined): boolean {
  if (!minimum) return false;
  const a = parts(current);
  const b = parts(minimum);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return false;
}
