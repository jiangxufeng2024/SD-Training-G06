# 迭代 5 · 证据（红 / 绿 / 变异）

- 轮次：iter-05（半天 5 / 第 3 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9
- 实现前入口：迭代 3 的 `src/app.ts` 只有审批/驳回路由，`return` / `renew` 路由不存在（404）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-28 21:41）：

```
pnpm exec vitest run tests/iter05.test.ts
```

原始输出（摘录，退出码 1）：

```
 FAIL  tests/iter05.test.ts > ... > AC-4.1 归还借出中的图书成功：状态变已归还、记录归还时间、可借数由 1 变 2
AssertionError: expected 404 to be 200 // Object.is equality
 FAIL  tests/iter05.test.ts > ... > AC-4.2 重复归还已归还的记录被拒
AssertionError: expected 404 to be 200 // Object.is equality
 FAIL  tests/iter05.test.ts > ... > AC-4.3 首次续借成功
AssertionError: expected 404 to be 200 // Object.is equality
 FAIL  tests/iter05.test.ts > ... > AC-4.4 第二次续借被拒
AssertionError: expected 404 to be 200 // Object.is equality
 ❯ tests/iter05.test.ts:120:48
 Test Files  1 failed (1)
      Tests  4 failed (4)
```

<!-- ev AC-4.1 red 2026-12-28T21:41 -->
<!-- ev AC-4.2 red 2026-12-28T21:41 -->
<!-- ev AC-4.3 red 2026-12-28T21:41 -->
<!-- ev AC-4.4 red 2026-12-28T21:41 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-28 21:42）：`pnpm exec tsc --noEmit && pnpm exec vitest run`

原始输出（摘录，退出码 0）：

```
 ✓ tests/unit/rules.test.ts (5 tests) 3ms
 ✓ tests/iter03.test.ts (3 tests) 1047ms
 ✓ tests/iter02.test.ts (5 tests) 1181ms
 ✓ tests/iter05.test.ts (4 tests) 1188ms
   ✓ AC-4.1 归还借出中的图书成功：状态变已归还、记录归还时间、可借数由 1 变 2 1034ms
 Test Files  4 passed (4)
      Tests  17 passed (17)
```

<!-- ev AC-4.1 green 2026-12-28T21:42 -->
<!-- ev AC-4.2 green 2026-12-28T21:42 -->
<!-- ev AC-4.3 green 2026-12-28T21:42 -->
<!-- ev AC-4.4 green 2026-12-28T21:42 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：归还时不返还库存

- 改的位置：`src/domain/library.ts` 的 `returnBorrow`：`available_copies = available_copies + 1` → `+ 0`。
- 原始输出（摘录）：

```
 FAIL  tests/iter05.test.ts > ... > AC-4.1 归还借出中的图书成功
AssertionError: expected 1 to be 2 // Object.is equality
 FAIL  tests/iter05.test.ts > ... > AC-4.2 重复归还已归还的记录被拒
AssertionError: expected 1 to be 2 // Object.is equality
```

<!-- ev AC-4.1 mutation 2026-12-28T21:42 -->

### 变异 2（A3 变异点 2）：放行「已归还」的重复归还

- 改的位置：`src/domain/library.ts` 的 `returnBorrow`：`if (record.status !== 'borrowed')` → `if (record.status === 'pending')`。
- 原始输出（摘录）：

```
 FAIL  tests/iter05.test.ts > ... > AC-4.2 重复归还已归还的记录被拒
AssertionError: expected 200 to be 409 // Object.is equality
```

<!-- ev AC-4.2 mutation 2026-12-28T21:42 -->

### 变异 3（A3 变异点 3）：续借只延后 29 天

- 改的位置：`src/domain/library.ts` 的 `renewBorrow`：`this.config.renewDays` → `this.config.renewDays - 1`。
- 原始输出（摘录）：

```
 FAIL  tests/iter05.test.ts > ... > AC-4.3 首次续借成功
AssertionError: expected '2027-01-29' to be '2027-01-30' // Object.is equality
```

<!-- ev AC-4.3 mutation 2026-12-28T21:42 -->

### 变异 4（A3 变异点 4）：续借上限 off-by-one

- 改的位置：`src/domain/library.ts` 的 `renewBorrow`：`if (record.renewCount >= this.config.maxRenewals)` → `>`。
- 原始输出（摘录）：

```
 FAIL  tests/iter05.test.ts > ... > AC-4.4 第二次续借被拒
AssertionError: expected 200 to be 409 // Object.is equality
```

<!-- ev AC-4.4 mutation 2026-12-28T21:42 -->

- 四次变异后都已还原（`git status` 干净，与实现提交一致）。

## 4. 全量回归（本轮末）

命令（2026-12-28 21:43）：`pnpm verify`

```
> tsc --noEmit && vitest run
 ✓ tests/unit/rules.test.ts (5 tests)
 ✓ tests/iter03.test.ts (3 tests)
 ✓ tests/iter02.test.ts (5 tests)
 ✓ tests/iter05.test.ts (4 tests)
 Test Files  4 passed (4)
      Tests  17 passed (17)
```

## 5. 结论

- 本轮 4 条 AC 均先红后绿，4 次变异分别使对应 AC 变红（变异 1 同时使 AC-4.1/4.2 变红）；
- 未解释的红证据：无。

> unit 测试 `tests/unit/rules.test.ts` 的红绿证据沿用首次 TDD 记录（迭代 2，21:33 红 / 21:34 绿，见 `docs/iter-02/evidence.md`）。

<!-- ev unit rules.test.ts red 2026-12-28T21:33 -->
<!-- ev unit rules.test.ts green 2026-12-28T21:34 -->