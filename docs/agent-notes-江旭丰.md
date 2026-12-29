# agent-notes · 江旭丰（2024010940423）

> 与仓库根目录 `agent-notes.md` 同步的本文件，只保留江旭丰本人的记录。

## 第 2 轮 · 江旭丰

1. **我让 agent 做了什么**：按 US-1 / US-2 起草迭代 2 闸门 A 区的 4 条场景（AC-1.1、AC-1.2、AC-2.1、AC-2.3），并为本轮写 `tests/iter02.test.ts` 与 `tests/unit/rules.test.ts`。
2. **它错在哪**：第一版 AC-2.3 的 Given 只写「报名已截止」，没有把「截止时刻整点差一秒」写进 When；另外 `deadline` 一开始按普通字符串收，没要求带时区，跨时区比较会错位。
3. **我怎么发现的**：对照 PRD §6 的 AC-2.3 Then 逐字读，发现「已截止」两侧（17:59:59 / 18:00:00）没有都断言，于是 B 区判「改」把三次时钟拨动写进 A1；时区问题是在写 `schemas.ts` 时用 `node -e "Date.parse('2026-12-31 18:00')"` 复算发现按本机时区解析，改成 `.datetime({ offset: true })` 后重签 `node tools/approve.mjs 2 --by 江旭丰`（时间 2026-12-29T09:50）。

## 第 3 轮 · 江旭丰

1. **我让 agent 做了什么**：实现候补分支（满员写 `waitlisted` + 候补序号）、`closeActivity`、`listRegistrations` 与 4 处角色守卫，并按 A3 做 4 次变异后还原。
2. **它错在哪**：还原变异 3/4 时用整段字符串替换恢复守卫，第一版替换片段没带函数上下文，`src/app.ts` 里名单路由的 organizer 守卫一度没恢复——若我没查，AC-4.2 会在还原后继续返回 200，把红证据悄悄洗掉。
3. **我怎么发现的**：还原后 `grep -n "无权限" src/app.ts` 只数到 3 处（应为 4 处：发布、关闭、报名、名单），定位到 `GET /api/activities/:id/registrations` 少了守卫，补回后 `grep` 数到 4 处，再跑 `pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter02.test.ts tests/iter03.test.ts tests/unit/rules.test.ts` 得 `Tests  14 passed (14)`（时间 2026-12-29T09:57）。

## 第 5 轮 · 江旭丰

1. **我让 agent 做了什么**：起草迭代 5（半天 5）闸门 A 区的 2 条场景（AC-2.2、AC-2.7），写 `tests/iter05.test.ts`，并核对 AC-2.7 的并发断言。
2. **它错在哪**：第一版 AC-2.7 的「总记录恰好 2 条」差点被写成「名单 `items` 长度为 2」（忘了 29 个种子会变成 31 条），并发测试第一版也写成先后两次 `await register(...)`，等于没并发。
3. **我怎么发现的**：对着 PRD AC-2.7 的 Then 逐句拆：「恰好 2 条」限定的是 A、B 两人的记录，于是断言改为「名单 31 条 + A/B 各 1 条 + confirmed 恰 30 条」；把两次报名改成 `Promise.all` 同时发出。实现前跑到 AC-2.7 直接是绿的，意识到单线程同步实现天然满足并发结果，于是在闸门 A0 如实登记红豁免（不编假红），再签 `node tools/approve.mjs 5 --by 江旭丰`（时间 2026-12-29T09:57）。

## 第 6 轮 · 江旭丰

1. **我让 agent 做了什么**：实现限报 2 场检查（`register` 的第三道闸）、`cancel` 的取消 + 候补第 1 名递补 + 序号重排、`listMyRegistrations` 查询，并按 A3 做 4 次变异后还原。
2. **它错在哪**：第一版 `countActiveByMember` 把该同学的全部记录都数进去（含 `cancelled`），AC-2.4 的尾巴「取消活动二后再报活动三」照样返回 409；另外 `countActiveByMember` 第一版放在 `src/domain/activity-service.ts:200` 之外、与 `findRegistration` 查重顺序写反了，先限报会先报「最多同时报 2 场」而不是「已报名该活动」。
3. **我怎么发现的**：跑 `tests/iter06.test.ts` 时 AC-2.4 在「取消后重报」那步拿到 409，打开 `countActiveByMember` 的 SQL 发现少了 `status IN ('confirmed', 'waitlisted')` 条件，补上后重跑；再对照闸门 A0 的检查顺序「截止 → 重复 → 限报 → 名额」核对 `src/domain/activity-service.ts:100-113`，确认限报在查重之后，`pnpm verify` 得 `Tests  19 passed (19)`（时间 2026-12-29T10:00）。
