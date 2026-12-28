import { describe, expect, it } from 'vitest';
import { addDays, isOverdue, toDateStr } from '../../src/domain/rules.js';

describe('规则函数（单元测试）', () => {
  it('addDays 跨年：2026-12-31 + 30 天 = 2027-01-30', () => {
    expect(addDays('2026-12-31', 30)).toBe('2027-01-30');
  });

  it('addDays 跨月：2026-12-01 + 30 天 = 2026-12-31', () => {
    expect(addDays('2026-12-01', 30)).toBe('2026-12-31');
  });

  it('isOverdue 到期日当天不算逾期、次日算逾期', () => {
    const due = '2026-12-31';
    expect(isOverdue('borrowed', due, new Date('2026-12-31T10:00:00Z'))).toBe(false);
    expect(isOverdue('borrowed', due, new Date('2027-01-01T01:00:00Z'))).toBe(true);
  });

  it('isOverdue 非借出中状态永远不逾期', () => {
    expect(isOverdue('returned', '2026-12-31', new Date('2027-02-01T00:00:00Z'))).toBe(false);
    expect(isOverdue('pending', '2026-12-31', new Date('2027-02-01T00:00:00Z'))).toBe(false);
  });

  it('toDateStr 按 UTC 日期截取 YYYY-MM-DD', () => {
    expect(toDateStr(new Date('2026-12-31T23:59:00Z'))).toBe('2026-12-31');
  });
});