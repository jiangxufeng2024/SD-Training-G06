# 迭代 3 · 证据（红 / 绿 / 变异）

- 轮次：iter-03（半天 3 / 第 2 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9
- 实现前入口：迭代 2 的 `src/app.ts` 只有 `/api/books`、`/api/borrows` 两类路由，审批/驳回路由不存在（404）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-28 21:38）：

```
pnpm exec vitest run tests/iter03.test.ts
```

原始输出（摘录，退出码 1）：

```
 FAIL  tests/iter03.test.ts > ... > AC-3.1 管理员审批通过：状态变借出中、审批人为 M、应还日期为审批日往后 30 天
AssertionError: expected 404 to be 200 // Object.is equality
 FAIL  tests/iter03.test.ts > ... > AC-3.2 管理员驳回申请：状态变已驳回、保存原因、可借数 0→1、审批人为 M
AssertionError: expected 404 to be 200 // Object.is equality
 FAIL  tests/iter03.test.ts > ... > AC-3.3 非管理员审批被拒：返回 403、提示「无权限」、记录状态仍为待审批
AssertionError: expected 404 to be 403 // Object.is equality
 ❯ tests/iter03.test.ts:98:28
 Test Files  1 failed (1)
      Tests  3 failed (3)
```

<!-- ev AC-3.1 red 2026-12-28T21:38 -->
<!-- ev AC-3.2 red 2026-12-28T21:38 -->
<!-- ev AC-3.3 red 2026-12-28T21:38 -->

## 2. 绿：实现后同一命令再跑

实现过程中 `tsc --noEmit` 先报了一处类型错：`src/domain/library.ts(154,107): error TS2551: Property 'book_id' does not exist on type 'BorrowRecord'. Did you mean 'bookId'?`（把蛇形列名 `book_id` 当成领域对象字段用了），改成 `record.bookId` 后类型检查通过。

命令（2026-12-28 21:38）：`pnpm exec tsc --noEmit && pnpm exec vitest run`

原始输出（摘录，退出码 0）：

```
 ✓ tests/unit/rules.test.ts (5 tests) 4ms
 ✓ tests/iter03.test.ts (3 tests) 1029ms
   ✓ AC-3.1 管理员审批通过：状态变借出中、审批人为 M、应还日期为审批日往后 30 天 944ms
 ✓ tests/iter02.test.ts (5 tests) 1093ms
 Test Files  3 passed (3)
      Tests  13 passed (13)
```

<!-- ev AC-3.1 green 2026-12-28T21:38 -->
<!-- ev AC-3.2 green 2026-12-28T21:38 -->
<!-- ev AC-3.3 green 2026-12-28T21:38 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：应还日期少算 1 天

- 改的位置：`src/domain/library.ts` 的 `approveBorrow`：`addDays(toDateStr(now), this.config.loanDays)` → `loanDays - 1`。
- 命令：`pnpm exec vitest run tests/iter03.test.ts`（2026-12-28 21:39）
- 原始输出（摘录）：

```
 ❯ tests/iter03.test.ts:63:28
     63|     expect(record.dueDate).toBe('2026-12-31');
AssertionError: expected '2026-12-30' to be '2026-12-31'
 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
```

- 还原后 `git status` 干净（与实现提交一致）。

<!-- ev AC-3.1 mutation 2026-12-28T21:39 -->

### 变异 2（A3 变异点 2）：驳回时不返还库存

- 改的位置：`src/domain/library.ts` 的 `rejectBorrow`：`available_copies = available_copies + 1` → `+ 0`。
- 命令：`pnpm exec vitest run tests/iter03.test.ts`（2026-12-28 21:39）
- 原始输出（摘录）：

```
 ❯ tests/iter03.test.ts:88:102
     88|     expect((after.json() as { items: Array<{ availableCopies: number }> })...
AssertionError: expected 0 to be 1 // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
```

<!-- ev AC-3.2 mutation 2026-12-28T21:39 -->

### 变异 3（A3 变异点 3）：放行读者审批

- 改的位置：`src/app.ts` 的 `POST /api/borrows/:id/approve` 路由：`if (actor.role !== 'admin')` → `if (actor.role !== 'admin' && actor.role !== 'reader')`。
- 命令：`pnpm exec vitest run tests/iter03.test.ts`（2026-12-28 21:39）
- 原始输出（摘录）：

```
 ❯ tests/iter03.test.ts:98:28
     98|     expect(res.statusCode).toBe(403);
AssertionError: expected 200 to be 403 // Object.is equality
 Test Files  1 failed (1)
      Tests  1 failed | 2 passed (3)
```

<!-- ev AC-3.3 mutation 2026-12-28T21:39 -->

## 4. 全量回归（本轮末）

命令（2026-12-28 21:40）：`pnpm verify`

```
> tsc --noEmit && vitest run
 ✓ tests/unit/rules.test.ts (5 tests)
 ✓ tests/iter03.test.ts (3 tests)
 ✓ tests/iter02.test.ts (5 tests)
 Test Files  3 passed (3)
      Tests  13 passed (13)
```

## 5. 结论

- 本轮 3 条 AC 均先红后绿，并各有 1 次真实变异使对应测试变红；
- 发现并修复类型错 1 处（`record.book_id` → `record.bookId`，见 §2）；
- 未解释的红证据：无。

> unit 测试 `tests/unit/rules.test.ts` 的红绿证据沿用其首次 TDD 记录（迭代 2，21:33 红 / 21:34 绿，见 `docs/iter-02/evidence.md` §1–§2）；本轮全量回归中该文件 5 tests 通过。

<!-- ev unit rules.test.ts red 2026-12-28T21:33 -->
<!-- ev unit rules.test.ts green 2026-12-28T21:34 -->