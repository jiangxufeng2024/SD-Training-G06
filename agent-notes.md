# agent-notes · 第 6 组（每人一份，按轮追加）

> 组员：江旭丰（2024010940423）、袁慧恩（20240109410）。每位成员的完整记录另见 `docs/agent-notes-江旭丰.md` 与 `docs/agent-notes-袁慧恩.md`（两文件内容与本文件同步，便于 defense-prep 统计）。

## 第 2 轮 · 江旭丰

1. **我让 agent 做了什么**：按 US-1 / US-2 起草迭代 2 闸门 A 区的 4 条场景（AC-1.1、AC-1.2、AC-2.1、AC-2.3），并为本轮写 `tests/iter02.test.ts` 与 `tests/unit/rules.test.ts`。
2. **它错在哪**：第一版 AC-2.3 的 Given 只写「报名已截止」，没有把「截止时刻整点差一秒」写进 When；另外 `deadline` 一开始按普通字符串收，没要求带时区，跨时区比较会错位。
3. **我怎么发现的**：对照 PRD §6 的 AC-2.3 Then 逐字读，发现「已截止」两侧（17:59:59 / 18:00:00）没有都断言，于是 B 区判「改」把三次时钟拨动写进 A1；时区问题是在写 `schemas.ts` 时用 `node -e "Date.parse('2026-12-31 18:00')"` 复算发现按本机时区解析，改成 `.datetime({ offset: true })` 后重签 `node tools/approve.mjs 2 --by 江旭丰`（时间 2026-12-29T09:50）。

## 第 2 轮 · 袁慧恩

1. **我让 agent 做了什么**：跑第 2 轮验收测试与 `node tools/ac-coverage.mjs --iter 2`，生成抽验单 `docs/iter-02/spot-check-2026-12-29-015210-lcim.md`，并核对 `evidence.md` 的红/绿/变异记录。
2. **它错在哪**：`evidence.md` 第一版只把两次变异写成正文描述，漏了 `<!-- ev AC-1.2 mutation ... -->` 标记，ac-coverage 会报「本轮没有变异记录」；另外变异 2 写成了「容量被放行返回 201」，实际是数据库 CHECK 拦成 500。
3. **我怎么发现的**：先读抽验单里「本轮有变异记录：是/否」一栏发现缺标记，再跑 `node tools/ac-coverage.mjs --iter 2` 看到 C5 提示；按测试输出原文 `expected 500 to be 400` 改正变异 2 说明，补上 mutation 标记并重跑，结果「4 条 AC 全过」（时间 2026-12-29T09:52）。

## 第 3 轮 · 袁慧恩

1. **我让 agent 做了什么**：起草迭代 3（半天 3）闸门 A 区的 6 条场景（AC-1.3、AC-1.4、AC-2.5、AC-2.6、AC-4.1、AC-4.2），并写 `tests/iter03.test.ts`。
2. **它错在哪**：B2 只写了「AI 可能脑补的一处」而没写反盖章的核对理由，`node tools/approve.mjs 3 --by 袁慧恩` 第一次被 checkB 拒（提示「全部标已核对/无改动时 B2 要写一句逐条核对的理由」）；另外 AC-4.2 第一版只打算断言 403，没打算断言响应体里不含他人信息。
3. **我怎么发现的**：跑 `approve.mjs 3` 看到签字失败提示后，回 B2 补上「逐条核对后确认 AI 未脑补……」；再对照 PRD 权限矩阵的「不泄露他人信息」，给 `tests/iter03.test.ts` 补 `expect(body.items).toBeUndefined()` 与 `not.toContain('member-b')`，重新签字成功（时间 2026-12-29T09:54）。

## 第 3 轮 · 江旭丰

1. **我让 agent 做了什么**：实现候补分支（满员写 `waitlisted` + 候补序号）、`closeActivity`、`listRegistrations` 与 4 处角色守卫，并按 A3 做 4 次变异后还原。
2. **它错在哪**：还原变异 3/4 时用整段字符串替换恢复守卫，第一版替换片段没带函数上下文，`src/app.ts` 里名单路由的 organizer 守卫一度没恢复——若我没查，AC-4.2 会在还原后继续返回 200，把红证据悄悄洗掉。
3. **我怎么发现的**：还原后 `grep -n "无权限" src/app.ts` 只数到 3 处（应为 4 处：发布、关闭、报名、名单），定位到 `GET /api/activities/:id/registrations` 少了守卫，补回后 `grep` 数到 4 处，再跑 `pnpm exec tsc --noEmit && pnpm exec vitest run tests/iter02.test.ts tests/iter03.test.ts tests/unit/rules.test.ts` 得 `Tests  14 passed (14)`（时间 2026-12-29T09:57）。

## 第 5 轮 · 江旭丰

1. **我让 agent 做了什么**：起草迭代 5（半天 5）闸门 A 区的 2 条场景（AC-2.2、AC-2.7），写 `tests/iter05.test.ts`，并核对 AC-2.7 的并发断言。
2. **它错在哪**：第一版 AC-2.7 的「总记录恰好 2 条」差点被写成「名单 `items` 长度为 2」（忘了 29 个种子会变成 31 条），并发测试第一版也写成先后两次 `await register(...)`，等于没并发。
3. **我怎么发现的**：对着 PRD AC-2.7 的 Then 逐句拆：「恰好 2 条」限定的是 A、B 两人的记录，于是断言改为「名单 31 条 + A/B 各 1 条 + confirmed 恰 30 条」；把两次报名改成 `Promise.all` 同时发出。实现前跑到 AC-2.7 直接是绿的，意识到单线程同步实现天然满足并发结果，于是在闸门 A0 如实登记红豁免（不编假红），再签 `node tools/approve.mjs 5 --by 江旭丰`（时间 2026-12-29T09:57）。

## 第 5 轮 · 袁慧恩

1. **我让 agent 做了什么**：把 `register` 改成 `db.transaction(...).immediate()` 整体包住，加重复报名 409 翻译，并按 A3 做 3 次变异后还原。
2. **它错在哪**：第一版把 `getActivityView(activityId)` 放在事务外、只把 INSERT 放进事务，等于查重和查名额之间仍有窗口（TOCTOU）；变异 1 改动的是 6 空格缩进的三行，第一次还原没核对缩进。
3. **我怎么发现的**：对照闸门 A1 的「一个 IMMEDIATE 事务里完成 截止检查 → 查重 → 名额/候补写入」逐行读 `src/domain/activity-service.ts:86-118`，发现 `getActivityView` 在事务外，把它搬进 `run` 回调并改用 `.immediate()`；还原后跑 `grep -n "findRegistration(activityId, memberId)\|>= activity.capacity"` 确认两处都在，`pnpm verify` 得 `Tests  16 passed (16)`（时间 2026-12-29T09:57）。

## 第 6 轮 · 袁慧恩

1. **我让 agent 做了什么**：起草迭代 6（半天 6）闸门 A 区的 3 条场景（AC-2.4、AC-3.1、AC-4.3），写 `tests/iter06.test.ts`。
2. **它错在哪**：第一版 AC-2.4 只写到「第 3 场被拒」，没写「取消候补中的活动二后再报活动三 → 201 confirmed」；AC-3.1 的 Then 起初只写「B 变已报名」，漏了「C 的候补序号变 1」与「已报名仍 30」。
3. **我怎么发现的**：对着 PRD AC-2.4 的「已取消的不算」与 AC-3.1 的「C 的候补序号变为 1、已报名人数仍为 30」逐句核，B 区判「改」把两处补进 A1（`tests/iter06.test.ts:91-127`、`129-163`），再签 `node tools/approve.mjs 6 --by 袁慧恩`（时间 2026-12-29T10:00）。

## 第 6 轮 · 江旭丰

1. **我让 agent 做了什么**：实现限报 2 场检查（`register` 的第三道闸）、`cancel` 的取消 + 候补第 1 名递补 + 序号重排、`listMyRegistrations` 查询，并按 A3 做 4 次变异后还原。
2. **它错在哪**：第一版 `countActiveByMember` 把该同学的全部记录都数进去（含 `cancelled`），AC-2.4 的尾巴「取消活动二后再报活动三」照样返回 409；另外 `countActiveByMember` 第一版放在 `src/domain/activity-service.ts:200` 之外、与 `findRegistration` 查重顺序写反了，先限报会先报「最多同时报 2 场」而不是「已报名该活动」。
3. **我怎么发现的**：跑 `tests/iter06.test.ts` 时 AC-2.4 在「取消后重报」那步拿到 409，打开 `countActiveByMember` 的 SQL 发现少了 `status IN ('confirmed', 'waitlisted')` 条件，补上后重跑；再对照闸门 A0 的检查顺序「截止 → 重复 → 限报 → 名额」核对 `src/domain/activity-service.ts:100-113`，确认限报在查重之后，`pnpm verify` 得 `Tests  19 passed (19)`（时间 2026-12-29T10:00）。
