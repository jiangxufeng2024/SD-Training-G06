# agent-notes · 袁慧恩（20240109410）

> 与仓库根目录 `agent-notes.md` 同步的本文件，只保留袁慧恩本人的记录。

## 第 2 轮 · 袁慧恩

1. **我让 agent 做了什么**：跑第 2 轮验收测试与 `node tools/ac-coverage.mjs --iter 2`，生成抽验单 `docs/iter-02/spot-check-2026-12-29-015210-lcim.md`，并核对 `evidence.md` 的红/绿/变异记录。
2. **它错在哪**：`evidence.md` 第一版只把两次变异写成正文描述，漏了 `<!-- ev AC-1.2 mutation ... -->` 标记，ac-coverage 会报「本轮没有变异记录」；另外变异 2 写成了「容量被放行返回 201」，实际是数据库 CHECK 拦成 500。
3. **我怎么发现的**：先读抽验单里「本轮有变异记录：是/否」一栏发现缺标记，再跑 `node tools/ac-coverage.mjs --iter 2` 看到 C5 提示；按测试输出原文 `expected 500 to be 400` 改正变异 2 说明，补上 mutation 标记并重跑，结果「4 条 AC 全过」（时间 2026-12-29T09:52）。

## 第 3 轮 · 袁慧恩

1. **我让 agent 做了什么**：起草迭代 3（半天 3）闸门 A 区的 6 条场景（AC-1.3、AC-1.4、AC-2.5、AC-2.6、AC-4.1、AC-4.2），并写 `tests/iter03.test.ts`。
2. **它错在哪**：B2 只写了「AI 可能脑补的一处」而没写反盖章的核对理由，`node tools/approve.mjs 3 --by 袁慧恩` 第一次被 checkB 拒（提示「全部标已核对/无改动时 B2 要写一句逐条核对的理由」）；另外 AC-4.2 第一版只打算断言 403，没打算断言响应体里不含他人信息。
3. **我怎么发现的**：跑 `approve.mjs 3` 看到签字失败提示后，回 B2 补上「逐条核对后确认 AI 未脑补……」；再对照 PRD 权限矩阵的「不泄露他人信息」，给 `tests/iter03.test.ts` 补 `expect(body.items).toBeUndefined()` 与 `not.toContain('member-b')`，重新签字成功（时间 2026-12-29T09:54）。

## 第 5 轮 · 袁慧恩

1. **我让 agent 做了什么**：把 `register` 改成 `db.transaction(...).immediate()` 整体包住，加重复报名 409 翻译，并按 A3 做 3 次变异后还原。
2. **它错在哪**：第一版把 `getActivityView(activityId)` 放在事务外、只把 INSERT 放进事务，等于查重和查名额之间仍有窗口（TOCTOU）；变异 1 改动的是 6 空格缩进的三行，第一次还原没核对缩进。
3. **我怎么发现的**：对照闸门 A1 的「一个 IMMEDIATE 事务里完成 截止检查 → 查重 → 名额/候补写入」逐行读 `src/domain/activity-service.ts:86-118`，发现 `getActivityView` 在事务外，把它搬进 `run` 回调并改用 `.immediate()`；还原后跑 `grep -n "findRegistration(activityId, memberId)\|>= activity.capacity"` 确认两处都在，`pnpm verify` 得 `Tests  16 passed (16)`（时间 2026-12-29T09:57）。

## 第 6 轮 · 袁慧恩

1. **我让 agent 做了什么**：起草迭代 6（半天 6）闸门 A 区的 3 条场景（AC-2.4、AC-3.1、AC-4.3），写 `tests/iter06.test.ts`。
2. **它错在哪**：第一版 AC-2.4 只写到「第 3 场被拒」，没写「取消候补中的活动二后再报活动三 → 201 confirmed」；AC-3.1 的 Then 起初只写「B 变已报名」，漏了「C 的候补序号变 1」与「已报名仍 30」。
3. **我怎么发现的**：对着 PRD AC-2.4 的「已取消的不算」与 AC-3.1 的「C 的候补序号变为 1、已报名人数仍为 30」逐句核，B 区判「改」把两处补进 A1（`tests/iter06.test.ts:91-127`、`129-163`），再签 `node tools/approve.mjs 6 --by 袁慧恩`（时间 2026-12-29T10:00）。
