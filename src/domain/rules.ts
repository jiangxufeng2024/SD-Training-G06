import type { BorrowStatus } from './types.js';

/** 把 Date 按 UTC 截成 YYYY-MM-DD（本系统的“今天”统一用 UTC 日期字符串比较）。 */
export function toDateStr(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** YYYY-MM-DD 加 n 天，返回 YYYY-MM-DD。 */
export function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const base = Date.UTC(y as number, (m as number) - 1, d as number);
  return new Date(base + days * 86_400_000).toISOString().slice(0, 10);
}

/** 逾期 = 借出中 且 今天晚于应还日期（到期日当天仍算在借期内，不算逾期）。 */
export function isOverdue(status: BorrowStatus, dueDate: string | null, now: Date): boolean {
  if (status !== 'borrowed' || !dueDate) return false;
  return toDateStr(now) > dueDate;
}

export interface BorrowEligibilityInput {
  availableCopies: number;
  activeCount: number;
  maxActiveBorrows: number;
}

export type BorrowRejection = { ok: false; reason: 'no_stock' | 'borrow_limit'; message: string };

/** 借阅申请的两道闸：先看库存，再看该读者未归还（待审批 + 借出中）条数。 */
export function checkBorrowEligibility(input: BorrowEligibilityInput): { ok: true } | BorrowRejection {
  if (input.availableCopies <= 0) {
    return { ok: false, reason: 'no_stock', message: '无可借库存' };
  }
  if (input.activeCount >= input.maxActiveBorrows) {
    return { ok: false, reason: 'borrow_limit', message: `最多同时借 ${input.maxActiveBorrows} 本` };
  }
  return { ok: true };
}