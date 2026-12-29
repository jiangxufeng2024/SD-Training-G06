# 迭代 2 · 证据（红 / 绿 / 变异）

- 轮次：iter-02（半天 2 / 第 1 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9，better-sqlite3（预编译）
- 实现前入口：`src/` 下还没有任何文件（commit `4c583fc` 只含闸门与测试）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-29 09:50）：

```
pnpm exec vitest run tests/iter02.test.ts tests/unit/rules.test.ts
```

原始输出（摘录，失败）：

```
 FAIL  tests/iter02.test.ts [ tests/iter02.test.ts ]
Error: Failed to load url ../src/app.js (resolved id: ../src/app.js) in D:/SD-Training-G06/tests/iter02.test.ts. Does the file exist?

 FAIL  tests/unit/rules.test.ts [ tests/unit/rules.test.ts ]
Error: Failed to load url ../../src/domain/rules.js (resolved id: ../../src/domain/rules.js) in D:/SD-Training-G06/tests/unit/rules.test.ts. Does the file exist?

 Test Files  2 failed (2)
      Tests  no tests
```

说明：实现前 `src/app.ts` 与 `src/domain/rules.js` 都不存在，4 条 AC 测试与 1 个单元测试文件全部加载失败——这是本轮真实的红。

逐条红证据标记（ac-coverage 按这些标记核 C5）：

<!-- ev AC-1.1 red 2026-12-29T09:50 -->
<!-- ev AC-1.2 red 2026-12-29T09:50 -->
<!-- ev AC-2.1 red 2026-12-29T09:50 -->
<!-- ev AC-2.3 red 2026-12-29T09:50 -->
<!-- ev unit rules.test.ts red 2026-12-29T09:50 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-29 09:51）：`pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter02.test.ts tests/unit/rules.test.ts`

原始输出（摘录，退出码 0）：

```
 ✓ tests/unit/rules.test.ts (4 tests) 3ms
 ✓ tests/iter02.test.ts (4 tests) 1875ms
   ✓ 迭代 1 · 发布活动与报名垂直切片 > AC-1.1 组织者发布活动成功：新增 1 个报名中的活动，已报名 0、候补 0 1617ms

 Test Files  2 passed (2)
      Tests  8 passed (8)
```

<!-- ev AC-1.1 green 2026-12-29T09:51 -->
<!-- ev AC-1.2 green 2026-12-29T09:51 -->
<!-- ev AC-2.1 green 2026-12-29T09:51 -->
<!-- ev AC-2.3 green 2026-12-29T09:51 -->
<!-- ev unit rules.test.ts green 2026-12-29T09:51 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：截止判定 `>=` → `>`

- 改的位置：`src/domain/rules.ts` 的 `isRegistrationClosed`：`input.nowMs >= input.deadlineMs` 改成 `input.nowMs > input.deadlineMs`。
- 命令：`pnpm exec vitest run tests/iter02.test.ts`（2026-12-29 09:51）
- 原始输出（摘录）：

```
 × 迭代 1 · 发布活动与报名垂直切片 > AC-2.3 报名已截止后报名被拒：截止时刻整点即拒、不产生记录、人数不变
   → expected 201 to be 409 // Object.is equality
 FAIL  tests/iter02.test.ts > 迭代 1 · 发布活动与报名垂直切片 > AC-2.3 ...
 Test Files  1 failed (1)
      Tests  1 failed | 3 passed (4)
```

- 说明：截止时刻整点（18:00:00）那次报名被放行（201 而不是 409）——「截止时刻算已截止」这半条被测试抓住。
- 还原后：`pnpm exec vitest run tests/iter02.test.ts` → `Tests  4 passed (4)`。

<!-- ev AC-2.3 mutation 2026-12-29T09:51 -->

### 变异 2（A3 变异点 2）：容量校验 `.positive()` → `.min(-100)`

- 改的位置：`src/domain/schemas.ts` 的 `createActivitySchema.capacity`。
- 命令：`pnpm exec vitest run tests/iter02.test.ts`（2026-12-29 09:51）
- 原始输出（摘录）：

```
 × 迭代 1 · 发布活动与报名垂直切片 > AC-1.2 容量为 0 或 -1 被拒：提示「容量必须为正整数」、活动总数仍为 0
   → expected 500 to be 400 // Object.is equality
 FAIL  tests/iter02.test.ts > 迭代 1 · 发布活动与报名垂直切片 > AC-1.2 ...
 Test Files  1 failed (1)
      Tests  1 failed | 3 passed (4)
```

- 说明：容量 0 绕过 Zod 后被 SQLite 的 `CHECK (capacity >= 1)` 拦下变成 500（不是 400「容量必须为正整数」）——AC-1.2 如实变红，证明断言同时守住了状态码与文案。
- 还原后：全量 `Tests  8 passed (8)`（2026-12-29 09:51）。

<!-- ev AC-1.2 mutation 2026-12-29T09:51 -->

## 4. 全量回归（本轮末）

命令（2026-12-29 09:52）：`pnpm verify`

```
> tsc --noEmit && vitest run
 ✓ tests/unit/rules.test.ts (4 tests)
 ✓ tests/iter02.test.ts (4 tests)
 Test Files  2 passed (2)
      Tests  8 passed (8)
```

## 5. 结论

- 本轮 4 条 AC 均先红后绿；其中 AC-2.3、AC-1.2 各被 1 次真实变异验证断言有效；
- 单元测试 `tests/unit/rules.test.ts` 覆盖截止判定（截止前/整点/之后/已关闭）与候补序号递增，已先红后绿；
- 未解释的红证据：无。
