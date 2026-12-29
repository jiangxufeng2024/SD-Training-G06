# 3 分钟演示脚本 · 第 6 组（社团活动报名与候补系统）

> 用途：半天 8 展台答辩，3 分钟内跑完「发布 → 报名 → 候补 → 取消递补 → 名单」主流程，并当场演示一条 AC 的红→绿。
> 身份用请求头模拟（课程固定范围）：组织者 `x-user-id: org-1`、`x-user-role: organizer`；同学 `x-user-id: member-a/b/c`、`x-user-role: member`。

## 0:00–0:20　开场（江旭丰）

- 一句话：把社团活动「群里接龙、手动数人头」变成「发布 → 报名（满员进候补）→ 取消自动递补 → 看名单」的可判定闭环。
- 技术栈：TypeScript 5.7 + Node 22 + Fastify 5 + Zod 3 + better-sqlite3 12 + Vitest 2；`pnpm verify` = 19 passed（15 条 AC + 4 条单元规则）。

## 0:20–1:20　主流程现场跑（江旭丰）

启动：`pnpm start`（监听 `http://127.0.0.1:3000`，数据库 `data/activities.sqlite`；先删掉旧 `data/activities.sqlite` 可重置）。

用 3 条 curl 串起主流程（另开终端；`-H 'content-type: application/json'`）：

1. 组织者发布活动（AC-1.1）：`POST /api/activities`，body `{"title":"迎新晚会","capacity":2,"deadline":"2027-01-10T18:00:00+08:00"}` → 201，`status=open`、`confirmedCount=0`。
2. 容量 0 被拒（AC-1.2）：同样接口 `{"capacity":0,...}` → 400，`message` 含「容量必须为正整数」。
3. 同学 A、B 报名（AC-2.1）：`POST /api/activities/1/registrations`（`member-a`、`member-b`）→ 各 201、`confirmed`，`GET /api/activities` 看到 `confirmedCount` 0→1→2。
4. 同学 C 报名满员进候补（AC-2.5 / AC-2.6）：`member-c` 报名 → 201、`status=waitlisted`、`waitlistSeq=1`。
5. 越权被拒（AC-1.3 / AC-4.2）：`member-a` 调 `POST /api/activities/1/close` 与 `GET /api/activities/1/registrations` → 均 403、`reason=forbidden`、`message` 含「无权限」。
6. 组织者看名单（AC-4.1）：`GET /api/activities/1/registrations`（organizer）→ 3 条（2 已报名 + 1 候补，候补带 `waitlistSeq=1`）。

## 1:20–2:20　缺口收口（袁慧恩）

7. 取消与自动递补（AC-3.1）：`member-a` 调 `POST /api/activities/1/cancel` → 200、`status=cancelled`；再查名单 → `member-c` 变 `confirmed`（`waitlistSeq=null`），`confirmedCount` 仍 2。
8. 每人限报 2 场（AC-2.4）：`member-a` 已有 1 场有效报名（取消后为 0）可再报；让 `member-c` 报满 2 场后报第 3 场 → 409、`reason=registration_limit`、`message` 含「最多同时报 2 场」。
9. 重复报名（AC-2.2）：同一同学对同一活动再报 → 409、`reason=already_registered`、`message` 含「已报名该活动」。
10. 我的记录（AC-4.3）：`GET /api/me/registrations`（`member-a`）→ 只返回自己的记录（含 `activityTitle`、`status`、`waitlistSeq`），不含他人。
11. 截止后报名（AC-2.3）：活动 `deadline` 已过的，`POST .../registrations` → 409、`reason=registration_closed`。

## 2:20–2:50　红→绿现场（袁慧恩 + 江旭丰）

老师指定任意一条 AC 时，按下面的办法切提交（`git log --oneline` 里每轮都有「test(iter-NN)（红）」与「feat(iter-NN)（绿）」两次提交）：

- 例：AC-2.4 → `git log --oneline | grep iter-06` 找到 `test(iter-06)` 与 `feat(iter-06)`；
  - 切到 `test(iter-06)`：`pnpm exec vitest run tests/iter06.test.ts -t "AC-2.4"` → 红（`expected 201 to be 409`）；
  - 切回 `feat(iter-06)`：同一命令 → 绿（1 passed）。
- 现场变异（教师抽验用）：把 `src/domain/activity-service.ts:108` 的 `>=` 改成 `>` → AC-2.4 变红（`expected 201 to be 409`）；改回 → 绿。或把 `:107` 的 `renumberWaitlist` 调用删掉 → AC-3.1 变红（`expected 2 to be 1`）。

## 2:50–3:00　收尾（江旭丰）

- `pnpm verify` → 19 passed（`tsc --noEmit` + 全部测试）。
- 主动交代：AC-2.7 并发红证据按机制豁免（单线程同步 SQLite 下无法先红，用变异验证）；needs 盘问未单独落盘；跨进程并发未压测。

## 备答（可能被问）

1. **为什么截止时刻整点算截止？** 判据写死 `nowMs >= deadlineMs`，测试用固定时钟验 17:59:59 可报、18:00:00 起被拒（AC-2.3）。
2. **候补序号会重复吗？** 报名与取消都在 `db.transaction(...).immediate()` 里，序号取当前候补队列最大值 +1；取消后 `renumberWaitlist` 重排 1..n（AC-2.6 / AC-3.1）。
3. **「有效报名」怎么算？** 只算 `confirmed + waitlisted`，`cancelled` 不计入限报 2 场；但「我的报名记录」返回全部状态（含已取消）。
4. **哪个权限最容易被绕过？** 名单只给 `organizer`，同学请求 403 且响应体不含 `items`、不含他人 id（AC-4.1 / AC-4.2，变异 3 验证）。
5. **最薄弱的地方？** 并发只在单进程内验证、没做跨进程压测；没有真实登录鉴权（请求头模拟身份，课程范围外）；needs 盘问缺一份记录（见报告 10.3）。
