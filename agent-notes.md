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
