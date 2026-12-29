# 迭代 5 · 证据（红 / 绿 / 变异）

- 轮次：iter-05（半天 5 / 第 3 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9，better-sqlite3（预编译）
- 实现前入口：迭代 3 的实现（报名按 `UNIQUE(activity_id, member_id)` 直接写入、重复提交未翻译成 409；报名未包事务）（commit `f747251` 只加第 3 轮闸门与测试）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-29 09:57）：

```
pnpm exec vitest run tests/iter05.test.ts
```

原始输出（摘录）：

```
 × 迭代 3 · 重复报名幂等与并发抢最后 1 个名额 > AC-2.2 重复报名被拒：409 already_registered、仍只有 1 条记录、人数不变
   → expected 500 to be 409 // Object.is equality
 ✓ 迭代 3 · 重复报名幂等与并发抢最后 1 个名额 > AC-2.7 两人同时抢最后 1 个名额：恰好 1 人已报名、1 人候补 1 号，已报名 30 不超容量、总记录 2 条
 Test Files  1 failed (1)
      Tests  1 failed | 1 passed (2)
```

说明：AC-2.2 真实变红——重复报名撞 `UNIQUE` 约束、未被翻译成 409（返回 500）。**AC-2.7 在迭代 3 的同步实现下就已经通过**（better-sqlite3 同步 API + Node 单线程，两个 `Promise.all` 报名天然串行），本轮无法先红；按闸门 A0 的说明走课程的红证据豁免，改用两处变异证明断言有效。

逐条红证据标记：

<!-- ev AC-2.2 red 2026-12-29T09:57 -->
<!-- ev AC-2.7 red waived 单线程同步 SQLite 下两条报名天然串行，迭代 3 的同步实现已满足并发结果、本轮无法先红；AC-2.7 的断言改由变异 2 与「confirmed 恰 30 条」反向验证 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-29 09:57）：`pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter05.test.ts`

```
 ✓ tests/iter05.test.ts (2 tests) 447ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
```

全量：`pnpm verify`（2026-12-29 09:57）

```
 Test Files  4 passed (4)
      Tests  16 passed (16)
```

<!-- ev AC-2.2 green 2026-12-29T09:57 -->
<!-- ev AC-2.7 green 2026-12-29T09:57 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：去掉重复报名检查

- 改的位置：`src/domain/activity-service.ts` 的 `register` 删除 `if (this.findRegistration(activityId, memberId)) throw new AppError(409, 'already_registered', ...)` 三行。
- 命令：`pnpm exec vitest run tests/iter05.test.ts -t "AC-2.2"`（2026-12-29 09:57）
- 原始输出（摘录）：

```
 × 迭代 3 · 重复报名幂等与并发抢最后 1 个名额 > AC-2.2 重复报名被拒：409 already_registered、仍只有 1 条记录、人数不变
   → expected 500 to be 409 // Object.is equality
      Tests  1 failed | 1 skipped (2)
```

- 说明：查重被删后重复提交撞 `UNIQUE` 变成 500——AC-2.2 的 409 与文案断言变红（记录条数与计数仍被数据库约束守住，这正是「应用层翻译」被单独测出来的原因）。
- 还原后：`Tests  2 passed (2)`。

<!-- ev AC-2.2 mutation 2026-12-29T09:57 -->

### 变异 2（A3 变异点 2）：容量判断 `>=` → `>`（off-by-one）

- 改的位置：`src/domain/activity-service.ts` 的 `register`：`activity.confirmedCount >= activity.capacity` → `>`。
- 命令：`pnpm exec vitest run tests/iter05.test.ts -t "AC-2.7"`（2026-12-29 09:57）
- 原始输出（摘录）：

```
 × 迭代 3 · 重复报名幂等与并发抢最后 1 个名额 > AC-2.7 两人同时抢最后 1 个名额：恰好 1 人已报名、1 人候补 1 号，已报名 30 不超容量、总记录 2 条
   → expected [ 'confirmed', 'confirmed' ] to deeply equal [ 'confirmed', 'waitlisted' ]
      Tests  1 failed | 1 skipped (2)
```

- 说明：最后 1 个名额被两人同时写成 `confirmed`（已报名 31 > 容量 30）——AC-2.7 的「恰好 1 人已报名、另 1 人候补」被测试抓住，证明并发断言不是摆设（这也是 AC-2.7 红证据豁免后的反向验证）。
- 还原后：`Tests  2 passed (2)`。

<!-- ev AC-2.7 mutation 2026-12-29T09:57 -->

### 变异 3（A3 变异点 3）：查重条件改成永远查不到（`memberId` → `'nobody'`）

- 改的位置：`src/domain/activity-service.ts` 的 `register`：`this.findRegistration(activityId, memberId)` → `this.findRegistration(activityId, 'nobody')`。
- 命令：`pnpm exec vitest run tests/iter05.test.ts -t "AC-2.2"`（2026-12-29 09:57）
- 原始输出（摘录）：

```
 × 迭代 3 · 重复报名幂等与并发抢最后 1 个名额 > AC-2.2 重复报名被拒：409 already_registered、仍只有 1 条记录、人数不变
   → expected 500 to be 409 // Object.is equality
      Tests  1 failed | 1 skipped (2)
```

- 说明：与变异 1 同结果——证明测试红在「409 翻译」这个关键点上，不依赖某一种改坏写法。
- 还原后：`grep -n "findRegistration(activityId, memberId)" src/domain/activity-service.ts` 与 `grep -n ">= activity.capacity"` 两处均恢复；`Tests  16 passed (16)`（2026-12-29 09:57）。

<!-- ev AC-2.2 mutation 2026-12-29T09:57 -->

## 4. 全量回归（本轮末）

命令（2026-12-29 09:57）：`pnpm verify`

```
 Test Files  4 passed (4)
      Tests  16 passed (16)
```

> `tests/unit/rules.test.ts` 本轮未改动，红/绿证据沿用迭代 2 的记录（2026-12-29T09:50 红、09:51 绿），放此处仅为关闭 ac-coverage 的 W3 提示。

<!-- ev unit rules.test.ts red 2026-12-29T09:50 -->
<!-- ev unit rules.test.ts green 2026-12-29T09:51 -->

## 5. 结论

- 本轮 AC-2.2 先红后绿，并被 2 次真实变异验证断言有效（变异 1、3）；
- AC-2.7 的并发结果在迭代 3 同步实现下已成立（课程机制内红证据豁免，理由见上），由变异 2（`>=`→`>`）验证断言能在超员时变红；
- 未解释的红证据：无（AC-2.7 红证据为显式豁免，已在 ac-coverage 输出可见）。
