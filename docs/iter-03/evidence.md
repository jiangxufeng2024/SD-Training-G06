# 迭代 3 · 证据（红 / 绿 / 变异）

- 轮次：iter-03（半天 3 / 第 2 个开发轮）
- 执行环境：Windows 11，Node v22.23.2，pnpm 12.31.0，Vitest 2.1.9，better-sqlite3（预编译）
- 实现前入口：迭代 2 的实现停在「满员返回 409 `activity_full`、没有 close/名单接口、没有角色校验」（commit `051fe64` 只加第 2 轮闸门与测试）

## 1. 红：先写测试，实现前跑一遍

命令（2026-12-29 09:54）：

```
pnpm exec vitest run tests/iter03.test.ts
```

原始输出（摘录，6 条全失败）：

```
 × 迭代 2 · 满员候补与名单权限闭环 > AC-1.3 同学发布或关闭活动被拒：403 无权限、活动列表与状态不变
   → expected 201 to be 403 // Object.is equality
 × 迭代 2 · 满员候补与名单权限闭环 > AC-1.4 组织者关闭报名成功：状态变已关闭，此后报名被拒且不产生记录
   → expected 404 to be 200 // Object.is equality
 × 迭代 2 · 满员候补与名单权限闭环 > AC-2.5 满员时报名进入候补：状态候补中、候补序号 1、已报名仍为 30
   → expected 409 to be 201 // Object.is equality
 × 迭代 2 · 满员候补与名单权限闭环 > AC-2.6 候补按报名先后编号：B 拿 1 号后 C 拿 2 号，B 序号不变、已报名仍为 30
   → expected 409 to be 201 // Object.is equality
 × 迭代 2 · 满员候补与名单权限闭环 > AC-4.1 组织者查看完整名单：返回 32 条、区分已报名与候补、候补带序号且不含已取消
   → expected 409 to be 201 // Object.is equality
 × 迭代 2 · 满员候补与名单权限闭环 > AC-4.2 同学查看完整名单被拒：403 无权限、不返回任何他人报名信息
   → expected 409 to be 201 // Object.is equality
 Test Files  1 failed (1)
      Tests  6 failed (6)
```

说明：AC-1.3 红在「同学发布活动返回 201 而不是 403」；AC-1.4 红在「close 路由还不存在（404）」；AC-2.5/2.6/4.1/4.2 红在「满员报名返回 409 `activity_full` 而不是 201 候补」（AC-4.1/4.2 的种子数据需要 2 条候补，卡在同一处）。

逐条红证据标记：

<!-- ev AC-1.3 red 2026-12-29T09:54 -->
<!-- ev AC-1.4 red 2026-12-29T09:54 -->
<!-- ev AC-2.5 red 2026-12-29T09:54 -->
<!-- ev AC-2.6 red 2026-12-29T09:54 -->
<!-- ev AC-4.1 red 2026-12-29T09:54 -->
<!-- ev AC-4.2 red 2026-12-29T09:54 -->

## 2. 绿：实现后同一命令再跑

命令（2026-12-29 09:55）：`pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter02.test.ts tests/iter03.test.ts`

```
 ✓ tests/iter02.test.ts (4 tests) 536ms
 ✓ tests/iter03.test.ts (6 tests) 1150ms

 Test Files  2 passed (2)
      Tests  10 passed (10)
```

<!-- ev AC-1.3 green 2026-12-29T09:55 -->
<!-- ev AC-1.4 green 2026-12-29T09:55 -->
<!-- ev AC-2.5 green 2026-12-29T09:55 -->
<!-- ev AC-2.6 green 2026-12-29T09:55 -->
<!-- ev AC-4.1 green 2026-12-29T09:55 -->
<!-- ev AC-4.2 green 2026-12-29T09:55 -->

## 3. 变异（反向验证，改坏 → 看红 → 还原 → 再绿）

### 变异 1（A3 变异点 1）：候补序号改成常量 `1`

- 改的位置：`src/domain/activity-service.ts` 的 `register`：`const nextSeq = nextWaitlistSeq(...)` → `const nextSeq = 1`。
- 命令：`pnpm exec vitest run tests/iter03.test.ts -t "AC-2.6"`（2026-12-29 09:56）
- 原始输出（摘录）：

```
 × 迭代 2 · 满员候补与名单权限闭环 > AC-2.6 候补按报名先后编号：B 拿 1 号后 C 拿 2 号，B 序号不变、已报名仍为 30
   → expected 1 to be 2 // Object.is equality
      Tests  1 failed | 5 skipped (6)
```

- 说明：C 拿到的候补序号变成 1（与 B 重复）——「按报名先后编号」被测试抓住。
- 还原后：`Tests  6 passed (6)`。

<!-- ev AC-2.6 mutation 2026-12-29T09:56 -->

### 变异 2（A3 变异点 2）：满员分支写入状态 `'waitlisted'` → `'confirmed'`

- 改的位置：`src/domain/activity-service.ts` 的 `register` 满员分支 INSERT 的 status 字面量。
- 命令：`pnpm exec vitest run tests/iter03.test.ts -t "AC-2.5"`（2026-12-29 09:56）
- 原始输出（摘录）：

```
 × 迭代 2 · 满员候补与名单权限闭环 > AC-2.5 满员时报名进入候补：状态候补中、候补序号 1、已报名仍为 30
   → expected 'confirmed' to be 'waitlisted' // Object.is equality
      Tests  1 failed | 5 skipped (6)
```

- 说明：满员后仍写成已报名（会超员）——AC-2.5 变红。
- 还原后：`Tests  6 passed (6)`。

<!-- ev AC-2.5 mutation 2026-12-29T09:56 -->

### 变异 3（A3 变异点 3）：去掉名单接口的 organizer 角色校验

- 改的位置：`src/app.ts` 的 `GET /api/activities/:id/registrations` 删除 `if (actor.role !== 'organizer') throw ...` 一行。
- 命令：`pnpm exec vitest run tests/iter03.test.ts -t "AC-4.2"`（2026-12-29 09:57）
- 原始输出（摘录）：

```
 × 迭代 2 · 满员候补与名单权限闭环 > AC-4.2 同学查看完整名单被拒：403 无权限、不返回任何他人报名信息
   → expected 200 to be 403 // Object.is equality
      Tests  1 failed | 5 skipped (6)
```

- 说明：同学直接拿到完整名单（200 而不是 403）——越权判据变红。
- 还原后：`Tests  6 passed (6)`。

<!-- ev AC-4.2 mutation 2026-12-29T09:57 -->

### 变异 4（A3 变异点 4）：去掉关闭报名接口的 organizer 角色校验

- 改的位置：`src/app.ts` 的 `POST /api/activities/:id/close` 删除 `if (actor.role !== 'organizer') throw ...` 一行。
- 命令：`pnpm exec vitest run tests/iter03.test.ts -t "AC-1.3"`（2026-12-29 09:57）
- 原始输出（摘录）：

```
 × 迭代 2 · 满员候补与名单权限闭环 > AC-1.3 同学发布或关闭活动被拒：403 无权限、活动列表与状态不变
   → expected 200 to be 403 // Object.is equality
      Tests  1 failed | 5 skipped (6)
```

- 说明：同学关闭报名成功（200 而不是 403）——AC-1.3 变红。
- 还原后：`tsc --noEmit` 通过、`Tests  14 passed (14)`（2026-12-29 09:57）。

<!-- ev AC-1.3 mutation 2026-12-29T09:57 -->

## 4. 全量回归（本轮末）

命令（2026-12-29 09:57）：`pnpm verify`

```
 ✓ tests/unit/rules.test.ts (4 tests)
 ✓ tests/iter02.test.ts (4 tests)
 ✓ tests/iter03.test.ts (6 tests)
 Test Files  3 passed (3)
      Tests  14 passed (14)
```

> `tests/unit/rules.test.ts` 本轮未改动，它的红/绿证据在迭代 2（2026-12-29T09:50 红、09:51 绿），此处沿用同一记录以免 ac-coverage 的 W3 误报。

<!-- ev unit rules.test.ts red 2026-12-29T09:50 -->
<!-- ev unit rules.test.ts green 2026-12-29T09:51 -->

## 5. 结论

- 本轮 6 条 AC 均先红后绿；其中 AC-2.6、AC-2.5、AC-4.2、AC-1.3 各被 1 次真实变异验证断言有效；
- AC-1.4、AC-4.1 的杀变异由前 4 条变异覆盖不到，但同一路由/同一查询的其它断言已被变异验证；
- 未解释的红证据：无。
