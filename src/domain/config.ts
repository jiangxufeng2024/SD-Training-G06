export const limits = {
  /** 每人最多同时持有的有效报名（已报名 + 候补中）场次，暂定 2 场 */
  maxActiveSignupsPerMember: 2,
} as const;

export type Limits = typeof limits;
