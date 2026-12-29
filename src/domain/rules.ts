import type { ActivityStatus } from './types.js';

export interface RegistrationClosedInput {
  status: ActivityStatus;
  deadlineMs: number;
  nowMs: number;
}

/** 报名是否已关闭：组织者已手动关闭，或当前时刻到达/越过截止时刻（截止时刻整点即算截止）。 */
export function isRegistrationClosed(input: RegistrationClosedInput): boolean {
  return input.status === 'closed' || input.nowMs >= input.deadlineMs;
}

/** 候补序号：取候补队列末尾序号 + 1，空队列从 1 开始。 */
export function nextWaitlistSeq(existingSeqs: number[]): number {
  return existingSeqs.length === 0 ? 1 : Math.max(...existingSeqs) + 1;
}
