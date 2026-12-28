# 迭代 2 · 证据（红 / 绿 / 变异）

- 轮次：iter-02（半天 2 / 第 1 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9，better-sqlite3 12.11.1（预编译）
- 实现前入口：`src/app.ts` 只有 `/api/health` 的桩（commit `0cf2208`）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-28 21:33）：

```
pnpm exec vitest run tests/iter02.test.ts tests/unit/rules.test.ts
```

原始输出（摘录，退出码 1）：

```
 ❯ tests/iter02.test.ts (5 tests | 5 failed)
   × AC-1.1 管理员录入图书成功：新增 1 条记录、可借数为 2、按 ISBN 可查
     → expected 404 to be 201
   × AC-1.2 馆藏数为 0 被拒：提示「馆藏数必须为正整数」、库中图书数仍为 0
     → expected 404 to be 400
   × AC-2.1 借阅有库存的图书成功：生成待审批记录且可借数由 2 变 1
     → expected 404 to be 201
   × AC-2.2 无库存时借阅被拒：提示「无可借库存」、记录仍为 0、可借数仍为 0
     → expected 404 to be 201
   × AC-2.3 达到同时在借上限 3 本后被拒：第 4 条被拒、已有 3 条不变、书可借数不变
     → expected 404 to be 201
 FAIL  tests/unit/rules.test.ts [ tests/unit/rules.test.ts ]
 Error: Failed to load url ../../src/domain/rules.js (resolved id: ../../src/domain/rules.js)
 Test Files  2 failed (2)
      Tests  5 failed (5)
```

逐条红证据标记（ac-coverage 按这些标记核 C5）：

<!-- ev AC-1.1 red 2026-12-28T21:33 -->
<!-- ev AC-1.2 red 2026-12-28T21:33 -->
<!-- ev AC-2.1 red 2026-12-28T21:33 -->
<!-- ev AC-2.2 red 2026-12-28T21:33 -->
<!-- ev AC-2.3 red 2026-12-28T21:33 -->
<!-- ev unit rules.test.ts red 2026-12-28T21:33 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-28 21:34）：

```
pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter02.test.ts tests/unit/rules.test.ts
```

原始输出（摘录，退出码 0）：

```
 RUN  v2.1.9 D:/SD-Training-G06

 ✓ tests/unit/rules.test.ts (5 tests) 3ms
 ✓ tests/iter02.test.ts (5 tests) 845ms
   ✓ AC-1.1 管理员录入图书成功：新增 1 条记录、可借数为 2、按 ISBN 可查 705ms

 Test Files  2 passed (2)
      Tests  10 passed (10)
```

<!-- ev AC-1.1 green 2026-12-28T21:34 -->
<!-- ev AC-1.2 green 2026-12-28T21:34 -->
<!-- ev AC-2.1 green 2026-12-28T21:34 -->
<!-- ev AC-2.2 green 2026-12-28T21:34 -->
<!-- ev AC-2.3 green 2026-12-28T21:34 -->
<!-- ev unit rules.test.ts green 2026-12-28T21:34 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：库存判断 `<= 0` → `< 0`

- 改的位置：`src/domain/rules.ts` 的 `checkBorrowEligibility` 第一道闸。
- 命令：`pnpm exec vitest run tests/iter02.test.ts`（2026-12-28 21:34）
- 原始输出（摘录）：

```
 FAIL  tests/iter02.test.ts > ... > AC-2.2 无库存时借阅被拒：提示「无可借库存」、记录仍为 0、可借数仍为 0
AssertionError: expected 500 to be 409 // Object.is equality
 ❯ tests/iter02.test.ts:94:28
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
```

- 说明：无库存的申请被放行，扣减可借数时撞到 `CHECK (available_copies >= 0)`，接口变成 500（不是 409）——AC-2.2 如实变红。
- 还原后：`Tests  5 passed (5)`（2026-12-28 21:35）。

<!-- ev AC-2.2 mutation 2026-12-28T21:34 -->

### 变异 2（A3 变异点 2）：在借上限 `>=` → `>`

- 改的位置：`src/domain/rules.ts` 的 `checkBorrowEligibility` 第二道闸。
- 命令：`pnpm exec vitest run tests/iter02.test.ts`（2026-12-28 21:35）
- 原始输出（摘录）：

```
 FAIL  tests/iter02.test.ts > ... > AC-2.3 达到同时在借上限 3 本后被拒：第 4 条被拒、已有 3 条不变、书可借数不变
AssertionError: expected 201 to be 409 // Object.is equality
 ❯ tests/iter02.test.ts:116:28
 Test Files  1 failed (1)
      Tests  1 failed | 4 passed (5)
```

- 说明：第 4 条申请被错误放行（201 而不是 409）——off-by-one 被测试抓住。
- 还原后：`git status` 显示 `src/` 无改动（与实现提交一致）。

<!-- ev AC-2.3 mutation 2026-12-28T21:35 -->

## 4. 全量回归（本轮末）

命令（2026-12-28 21:36）：`pnpm verify`

```
> tsc --noEmit && vitest run
 ✓ tests/unit/rules.test.ts (5 tests)
 ✓ tests/iter02.test.ts (5 tests)
 Test Files  2 passed (2)
      Tests  10 passed (10)
```

## 5. 结论

- 本轮 5 条 AC 均先红后绿，并各有至少 1 次真实变异使测试变红；
- 单元测试 `tests/unit/rules.test.ts` 覆盖日期加法（跨年/跨月）、逾期边界、状态过滤，已先红后绿；
- 未解释的红证据：无。