import { describe, expect, it } from 'vitest';
import { isRegistrationClosed, nextWaitlistSeq } from '../../src/domain/rules.js';

describe('报名规则', () => {
  it('截止前且未关闭：可以报名', () => {
    expect(isRegistrationClosed({ status: 'open', deadlineMs: 1000, nowMs: 999 })).toBe(false);
  });

  it('到达截止时刻即视为已截止', () => {
    expect(isRegistrationClosed({ status: 'open', deadlineMs: 1000, nowMs: 1000 })).toBe(true);
    expect(isRegistrationClosed({ status: 'open', deadlineMs: 1000, nowMs: 1001 })).toBe(true);
  });

  it('组织者已关闭时，未到截止时间也视为已关闭', () => {
    expect(isRegistrationClosed({ status: 'closed', deadlineMs: 1000, nowMs: 1 })).toBe(true);
  });

  it('候补序号从 1 开始，按队列末尾 +1 递增', () => {
    expect(nextWaitlistSeq([])).toBe(1);
    expect(nextWaitlistSeq([1])).toBe(2);
    expect(nextWaitlistSeq([1, 2])).toBe(3);
  });
});
