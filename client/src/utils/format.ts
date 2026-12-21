import type { DepartmentStatus } from '@/stores/dashboard/types';

/**
 * 金额千分位：1280000 → '1,280,000.00'
 */
export function formatCurrency(amount: number, fractionDigits = 2): string {
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * 相对时间：刚刚 / N 分钟前 / N 小时前 / 昨天 HH:mm / MM-DD HH:mm / YYYY-MM-DD
 */
export function formatRelativeTime(isoString: string, now: Date = new Date()): string {
  const target = new Date(isoString);
  const diff = now.getTime() - target.getTime();

  if (Number.isNaN(diff)) return '';
  if (diff < 60 * 1000) return '刚刚';

  const minutes = Math.floor(diff / (60 * 1000));
  if (minutes < 60) return `${minutes} 分钟前`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;

  const time = `${pad(target.getHours())}:${pad(target.getMinutes())}`;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const dayDiff = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (dayDiff === 1) return `昨天 ${time}`;

  const month = pad(target.getMonth() + 1);
  const date = pad(target.getDate());
  if (target.getFullYear() === now.getFullYear()) return `${month}-${date} ${time}`;

  return `${target.getFullYear()}-${month}-${date}`;
}

/**
 * 部门预算状态 → 进度条颜色（CSS 变量，避免组件内硬编码色值）
 */
export function progressColor(status: DepartmentStatus): string {
  if (status === 'overbudget') return 'var(--progress-overbudget)';
  if (status === 'low') return 'var(--progress-low)';
  if (status === 'complete') return 'var(--progress-complete)';
  return 'var(--progress-normal)';
}
