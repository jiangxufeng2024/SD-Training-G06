# 迭代 6 · 证据（红 / 绿 / 变异）

- 轮次：iter-06（半天 6 / 第 4 个开发轮，收口轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9
- 实现前入口：迭代 5 的 `GET /api/borrows` 只返回 `{ items }`，不认 `status`/`page`/`pageSize`，记录里也没有 `overdue` 字段

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-28 21:44）：

```
pnpm exec vitest run tests/iter06.test.ts
```

原始输出（摘录，退出码 1）：

```
 FAIL  tests/iter06.test.ts > ... > AC-5.1 新读者查看借阅列表返回空列表（0 条）且带分页元信息
AssertionError: expected undefined to be 0 // Object.is equality   （total 缺失）
 FAIL  tests/iter06.test.ts > ... > AC-5.2 按状态筛选：status=borrowed 只返回 1 条借出中记录
AssertionError: expected [ ... ] to have a length of 1 but got 3
 ❯ tests/iter06.test.ts:73:24
 FAIL  tests/iter06.test.ts > ... > AC-5.3 到期日当天不逾期、次日逾期
AssertionError: expected undefined to be false // Object.is equality
 ❯ tests/iter06.test.ts:88:35
 Test Files  1 failed (1)
      Tests  3 failed | 2 passed (5)
```

> 说明：2 条非 AC 回归（重启后数据仍在、逾期续借被拒）在实现前已通过——它们测的是前面轮次已有的能力，本轮只做回归保护。

<!-- ev AC-5.1 red 2026-12-28T21:44 -->
<!-- ev AC-5.2 red 2026-12-28T21:44 -->
<!-- ev AC-5.3 red 2026-12-28T21:44 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-28 21:45）：`pnpm exec tsc --noEmit && pnpm exec vitest run`

原始输出（摘录，退出码 0）：

```
 ✓ tests/unit/rules.test.ts (5 tests) 3ms
 ✓ tests/iter03.test.ts (3 tests) 1273ms
 ✓ tests/iter06.test.ts (5 tests) 1375ms
   ✓ AC-5.1 新读者查看借阅列表返回空列表（0 条）且带分页元信息 1115ms
 ✓ tests/iter05.test.ts (4 tests) 1398ms
 ✓ tests/iter02.test.ts (5 tests) 1406ms
 Test Files  5 passed (5)
      Tests  22 passed (22)
```

<!-- ev AC-5.1 green 2026-12-28T21:45 -->
<!-- ev AC-5.2 green 2026-12-28T21:45 -->
<!-- ev AC-5.3 green 2026-12-28T21:45 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：total 多报 1 条

- 改的位置：`src/domain/library.ts` 的 `listBorrows`：`return { items, total, page, pageSize };` → `total: total + 1`。
- 原始输出（摘录）：

```
 FAIL  tests/iter06.test.ts > ... > AC-5.1 新读者查看借阅列表返回空列表
AssertionError: expected 1 to be +0 // Object.is equality
```

<!-- ev AC-5.1 mutation 2026-12-28T21:45 -->

### 变异 2（A3 变异点 2）：状态筛选条件取反

- 改的位置：`src/domain/library.ts` 的 `listBorrows`：`where.push('status = ?')` → `where.push('status != ?')`。
- 原始输出（摘录）：

```
 FAIL  tests/iter06.test.ts > ... > AC-5.2 按状态筛选：status=borrowed 只返回 1 条借出中记录
AssertionError: expected [ { id: 1, ... }, ...(1) ] to have a length of 1 but got 2
```

<!-- ev AC-5.2 mutation 2026-12-28T21:45 -->

### 变异 3（A3 变异点 3）：到期日当天算逾期

- 改的位置：`src/domain/rules.ts` 的 `isOverdue`：`toDateStr(now) > dueDate` → `>=`。
- 原始输出（摘录）：

```
 FAIL  tests/iter06.test.ts > ... > AC-5.3 到期日当天不逾期、次日逾期
AssertionError: expected true to be false // Object.is equality
```

<!-- ev AC-5.3 mutation 2026-12-28T21:45 -->

- 三次变异后都已还原（`git status` 干净，与实现提交一致）。

## 4. 全量回归（本轮末，也是全课收口）

命令（2026-12-28 21:46）：`pnpm verify`

```
> tsc --noEmit && vitest run
 ✓ tests/unit/rules.test.ts (5 tests)
 ✓ tests/iter03.test.ts (3 tests)
 ✓ tests/iter06.test.ts (5 tests)
 ✓ tests/iter05.test.ts (4 tests)
 ✓ tests/iter02.test.ts (5 tests)
 Test Files  5 passed (5)
      Tests  22 passed (22)
```

## 5. 结论

- 本轮 3 条 AC 均先红后绿，3 次变异分别使对应 AC 变红；
- 全课 15 条 AC（5+3+4+3）全部有测试、红绿证据与变异记录；4 个轮次的回归全绿；
- 未解释的红证据：无。

> unit 测试 `tests/unit/rules.test.ts` 的红绿证据沿用首次 TDD 记录（迭代 2，21:33 红 / 21:34 绿，见 `docs/iter-02/evidence.md`）。

<!-- ev unit rules.test.ts red 2026-12-28T21:33 -->
<!-- ev unit rules.test.ts green 2026-12-28T21:34 -->