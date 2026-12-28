# retro.md · 第 3 轮复盘

## 第 3 轮（2026-12-28）

- **卡在哪 / 怎么解**：`rejectBorrow` 里把数据库列名 `book_id` 直接当成领域对象字段用（`record.book_id`），`tsc --noEmit` 报 `src/domain/library.ts(154,107): error TS2551: Property 'book_id' does not exist on type 'BorrowRecord'`；解法：按领域模型改成 `record.bookId`，再跑 `pnpm verify` 13 个测试全绿（证据：`src/domain/library.ts:154`、trace `2026-12-28T21:38`）。
- **代价**：砍掉「重复审批单独一条 AC 测试」，本轮只实现 `invalid_state` 分支、不写第 4 条 AC；不砍就要在 PRD 15 条之外新增编号，并且迭代 5 的 AC-4.2（重复归还被拒）本来就会覆盖同一套状态不符分支。
- **下轮候选**：AC-4.2 的 Then 写死「重复归还被拒 + 状态仍已归还 + 可借数仍为 2」，并补一条「非管理员驳回也 403」的权限断言（前者已排迭代 5，后者记到这里供迭代 6 回归时评估，不新增 AC）。

<!-- 本轮只出现一次，未升级为规则 -->