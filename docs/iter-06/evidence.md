# 迭代 6 · 证据（红 / 绿 / 变异）

- 轮次：iter-06（半天 6 / 第 4 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9，better-sqlite3（预编译）
- 实现前入口：迭代 5 的实现（没有限报 2 场、没有取消与递补接口、没有我的报名记录接口）（commit `c38a379` 只加第 4 轮闸门与测试）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-29 10:00）：

```
pnpm exec vitest run tests/iter06.test.ts
```

原始输出（摘录，3 条全失败）：

```
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-2.4 有效报名达 2 场后报第 3 场被拒：409 最多同时报 2 场、第 3 场不产生记录、已有 2 条不变
   → expected 201 to be 409 // Object.is equality
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-3.1 已报名者取消后候补第 1 名自动递补：A 已取消、B 变已报名、C 序号变 1、已报名仍 30
   → expected 404 to be 200 // Object.is equality
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-4.3 同学查看自己的报名记录：只返回自己的 2 条（含活动名、状态、候补序号），不含他人记录
   → expected 404 to be 200 // Object.is equality
 Test Files  1 failed (1)
      Tests  3 failed (3)
```

说明：AC-2.4 红在「第 3 场报名被放行（201 而非 409）」；AC-3.1 与 AC-4.3 红在「取消报名与我的报名记录两个路由还不存在（404）」。

逐条红证据标记：

<!-- ev AC-2.4 red 2026-12-29T10:00 -->
<!-- ev AC-3.1 red 2026-12-29T10:00 -->
<!-- ev AC-4.3 red 2026-12-29T10:00 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-29 10:00）：`pnpm exec tsc --noEmit && pnpm verify`

```
 ✓ tests/iter05.test.ts (2 tests)
 ✓ tests/iter02.test.ts (4 tests)
 ✓ tests/iter06.test.ts (3 tests)
   ✓ 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-2.4 有效报名达 2 场后报第 3 场被拒：409 最多同时报 2 场、第 3 场不产生记录、已有 2 条不变 346ms
   ✓ 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-3.1 已报名者取消后候补第 1 名自动递补：A 已取消、B 变已报名、C 序号变 1、已报名仍 30 369ms
 ✓ tests/iter03.test.ts (6 tests)

 Test Files  5 passed (5)
      Tests  19 passed (19)
```

<!-- ev AC-2.4 green 2026-12-29T10:00 -->
<!-- ev AC-3.1 green 2026-12-29T10:00 -->
<!-- ev AC-4.3 green 2026-12-29T10:00 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：限报判断 `>=` → `>`

- 改的位置：`src/domain/activity-service.ts` 的 `register`：`this.countActiveByMember(memberId) >= this.limits.maxActiveSignupsPerMember` → `>`。
- 命令：`pnpm exec vitest run tests/iter06.test.ts -t "AC-2.4"`（2026-12-29 10:01）
- 原始输出（摘录）：

```
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-2.4 有效报名达 2 场后报第 3 场被拒：409 最多同时报 2 场、第 3 场不产生记录、已有 2 条不变
   → expected 201 to be 409 // Object.is equality
      Tests  1 failed | 2 skipped (3)
```

- 说明：第 3 场被放行（201 而不是 409）——限报 2 场的 off-by-one 被测试抓住。
- 还原后：`Tests  3 passed (3)`。

<!-- ev AC-2.4 mutation 2026-12-29T10:01 -->

### 变异 2（A3 变异点 2）：取消时不再把候补第 1 名递补为已报名

- 改的位置：`src/domain/activity-service.ts` 的 `cancel` 删除 `if (existing.status === 'confirmed') { ... }` 整段（不再查候补第 1 名、不再改它的状态）。
- 命令：`pnpm exec vitest run tests/iter06.test.ts -t "AC-3.1"`（2026-12-29 10:01）
- 原始输出（摘录）：

```
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-3.1 已报名者取消后候补第 1 名自动递补：A 已取消、B 变已报名、C 序号变 1、已报名仍 30
   → expected 29 to be 30 // Object.is equality
      Tests  1 failed | 2 skipped (3)
```

- 说明：A 取消后只释放名额、B 仍在候补，已报名数掉到 29——「候补第 1 名自动递补」变红。
- 还原后：`Tests  3 passed (3)`。

<!-- ev AC-3.1 mutation 2026-12-29T10:01 -->

### 变异 3（A3 变异点 3）：取消后不重排候补序号

- 改的位置：`src/domain/activity-service.ts` 的 `cancel` 删除 `this.renumberWaitlist(activityId);` 一行。
- 命令：`pnpm exec vitest run tests/iter06.test.ts -t "AC-3.1"`（2026-12-29 10:01）
- 原始输出（摘录）：

```
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-3.1 已报名者取消后候补第 1 名自动递补：A 已取消、B 变已报名、C 序号变 1、已报名仍 30
   → expected 2 to be 1 // Object.is equality
      Tests  1 failed | 2 skipped (3)
```

- 说明：B 递补后 C 的候补序号仍停在 2（期望 1）——「后续候补序号前移」变红。
- 还原后：`Tests  3 passed (3)`。

<!-- ev AC-3.1 mutation 2026-12-29T10:01 -->

### 变异 4（A3 变异点 4）：我的报名记录查成别人的（`=` → `<>`）

- 改的位置：`src/domain/activity-service.ts` 的 `listMyRegistrations` SQL：`WHERE r.member_id = ?` → `WHERE r.member_id <> ?`。
- 命令：`pnpm exec vitest run tests/iter06.test.ts -t "AC-4.3"`（2026-12-29 10:01）
- 原始输出（摘录）：

```
 × 迭代 4 · 取消自动递补与每人限报 2 场边界收口 > AC-4.3 同学查看自己的报名记录：只返回自己的 2 条（含活动名、状态、候补序号），不含他人记录
   → expected false to be true // Object.is equality
      Tests  1 failed | 2 skipped (3)
```

- 说明：返回的 `items` 里混进 `member-b` 的记录、`every(memberId === 'member-a')` 变红——「只看自己的」被测试守住。
- 还原后：`grep -n` 确认 `>= ... maxActiveSignupsPerMember`、`existing.status === 'confirmed'`、`this.renumberWaitlist(activityId);`、`WHERE r.member_id = ?` 四处全部恢复；`pnpm verify` → `Tests  19 passed (19)`（2026-12-29 10:01）。

<!-- ev AC-4.3 mutation 2026-12-29T10:01 -->

## 4. 全量回归（本轮末）

命令（2026-12-29 10:01）：`pnpm verify`

```
 Test Files  5 passed (5)
      Tests  19 passed (19)
```

> `tests/unit/rules.test.ts` 本轮未改动，红/绿证据沿用迭代 2 的记录（2026-12-29T09:50 红、09:51 绿）。

<!-- ev unit rules.test.ts red 2026-12-29T09:50 -->
<!-- ev unit rules.test.ts green 2026-12-29T09:51 -->

## 5. 结论

- 本轮 3 条 AC 均先红后绿；AC-2.4、AC-3.1（2 次）、AC-4.3 共 4 次真实变异全部使测试变红并还原；
- 15 条 AC 全部闭环：19 个测试（15 条 AC + 4 条单元规则）通过，`tsc --noEmit` 通过；
- 未解释的红证据：无。
