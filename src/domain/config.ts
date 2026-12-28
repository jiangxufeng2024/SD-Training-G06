export const limits = {
  /** 读者同时在借上限（待审批 + 借出中），暂定 3 本 */
  maxActiveBorrows: 3,
  /** 借期，暂定 30 天 */
  loanDays: 30,
  /** 每本最多续借次数，暂定 1 次 */
  maxRenewals: 1,
  /** 每次续借延长的天数，暂定 30 天 */
  renewDays: 30,
  /** 借阅记录每页默认条数 */
  defaultPageSize: 10,
  /** 借阅记录每页最大条数 */
  maxPageSize: 50,
} as const;

export type Limits = typeof limits;