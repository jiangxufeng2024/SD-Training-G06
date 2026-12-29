# 迭代 2 · 判据闸门（半天 2 / 第 1 个开发轮）

## A · AI 起草

### A0 本轮取自哪些用户故事

- 本轮故事：US-1《发布与关闭活动》（只取「发布」）、US-2《同学报名与满员候补》（只取「有名额时报名成功」「截止后拒绝」）
- 本轮场景：AC-1.1、AC-1.2、AC-2.1、AC-2.3（共 4 条，照抄 PRD §6 编号）
- 一句话：把「组织者发布一个有容量和截止时间的活动 → 同学报名 → 已报名数 +1」这条垂直切片打通；同时把「容量 0 或负数被拒」「报名截止后被拒」两条拒绝路径立住。
- 本轮不碰：关闭报名与越权（迭代 3）、满员进候补（迭代 3）、重复报名与并发（迭代 4）、取消递补与每人限报 2 场（迭代 5/6）。满员时本轮先返回 409 `activity_full`，迭代 3 改为候补队列。
- 状态取值约定（PRD 用中文，代码用英文）：活动状态 `open` = 报名中、`closed` = 已关闭；报名状态 `confirmed` = 已报名、`waitlisted` = 候补中、`cancelled` = 已取消。
- 身份约定：请求头 `x-user-id` + `x-user-role`（`member` = 同学、`organizer` = 组织者），缺任一或角色非法返回 401 `unauthorized`。

### A1 判据（一个场景一段）

#### AC-1.1　组织者发布活动成功

- **类型**：正常
- **Given**：组织者已登录（`x-user-id: org-1`、`x-user-role: organizer`）；系统里还没有任何活动
- **When**：组织者向 `POST /api/activities` 提交 `{ "title": "迎新晚会", "capacity": 30, "deadline": "2026-12-31T18:00:00+08:00" }`
- **Then**：返回 201；`activity.id > 0`、`title = 迎新晚会`、`capacity = 30`、`status = open`、`confirmedCount = 0`、`waitlistCount = 0`，`deadline` 与提交的是同一时刻（`Date.parse` 相等）；`GET /api/activities` 返回 `items` 恰有 1 条、`title = 迎新晚会`、`status = open`
- **级别**：L2
- **测试**：tests/iter02.test.ts:71

#### AC-1.2　容量为零或负数被拒

- **类型**：边界
- **Given**：组织者已登录；系统里还没有任何活动
- **When**：组织者向 `POST /api/activities` 提交容量 `0`；再提交容量 `-1`
- **Then**：两次都返回 400，`message` 含「容量必须为正整数」；随后 `GET /api/activities` 返回 `items` 长度为 0（活动总数仍为 0）
- **级别**：L3
- **测试**：tests/iter02.test.ts:92

#### AC-2.1　有名额时报名成功

- **类型**：正常
- **Given**：活动「迎新晚会」容量 30、截止 2026-12-31 18:00（+08:00），当前时间 2026-12-31 09:00；已有 29 位同学（`seed-1`…`seed-29`）状态为已报名；同学 A（`x-user-id: member-a`、`x-user-role: member`）未报名该活动
- **When**：A 向 `POST /api/activities/1/registrations` 提交 `{}`
- **Then**：返回 201；`registration.status = confirmed`、`memberId = member-a`、`activityId = 1`、`waitlistSeq = null`；`GET /api/activities` 中该活动 `confirmedCount = 30`、`waitlistCount = 0`
- **级别**：L2
- **测试**：tests/iter02.test.ts:107

#### AC-2.3　报名已截止后报名被拒（已关闭分支随 AC-1.4 在迭代 3 验）

- **类型**：边界
- **Given**：活动「迎新晚会」截止时间 2026-12-31 18:00（+08:00）；同学 A 未报名该活动
- **When**：把当前时间拨到截止时刻 `18:00:00` 整，A 报名；再把时间拨到 `18:00:01`，A 报名；最后拨回截止前 1 秒 `17:59:59`，A 报名
- **Then**：前两次都返回 409，`reason = registration_closed`、`message` 含「报名已截止」；此时 `GET /api/activities` 中该活动 `confirmedCount = 0`、`waitlistCount = 0`（不产生报名记录）；第三次（截止前 1 秒）返回 201、`status = confirmed`
- **级别**：L3
- **测试**：tests/iter02.test.ts:128

**本轮不变式**：任何被拒绝的报名（`registration_closed`、`activity_full`、参数非法）不得新增 `registrations` 行，也不得改变 `activities` 行；`confirmedCount` 永远不超过 `capacity`。截止判定用 `now >= deadline`（截止时刻整点即算截止），时间一律按 ISO 8601 带时区字符串解析。

### A2 本轮不做什么

| 砍掉的 | 谁的什么需求这轮没被满足 |
|---|---|
| 满员进候补（AC-2.5、AC-2.6） | 满员后报名的同学这轮只能拿到 409，进不了候补队列（迭代 3 补） |
| 关闭报名与越权拒绝（AC-1.3、AC-1.4） | 组织者这轮还不能手动关闭报名；同学调发布接口这轮也还没被拦（迭代 3 补） |
| 完整名单与我的记录（AC-4.1–4.3） | 组织者这轮看不到报名名单，同学也查不了自己的记录（迭代 3/6 补） |
| 重复报名、并发、限报 2 场、取消递补 | 本轮不做（迭代 4/5/6 补） |

### A2b 新增场景申请（本轮无）

| 想补的情况 | 为什么 PRD 当时没想到 | 建议编号 | 学生确认 |
|---|---|---|---|
| （无） | | | |

### A3 反向验证（变异）

- 变异点 1：`src/domain/rules.ts` 的 `isRegistrationClosed` 里 `nowMs >= deadlineMs` 改成 `nowMs > deadlineMs`（截止时刻整点不再算截止）。
  - 预期：AC-2.3 变红（截止时刻那次报名返回 201 而不是 409）；还原后变绿。
- 变异点 2：`src/domain/schemas.ts` 的 `capacity` 校验 `.positive(...)` 改成 `.min(-100, ...)`（容量 0 与 -1 被放行）。
  - 预期：AC-1.2 变红（容量 0 的发布返回 201 而不是 400）；还原后变绿。

---

## B · 学生审核

### B1 逐条批注

- B-AC-1.1 已核对，无改动（09:31）。补一句：deadline 要求带时区（`+08:00`），避免「18:00 是北京时间还是 UTC」扯皮。
- B-AC-1.2 已核对，无改动（09:31）。0 与 -1 两个值都验，负数不能被 `positive` 漏放。
- B-AC-2.1 已核对，无改动（09:32）。已报名数从 29 变 30 要能在 `GET /api/activities` 上看到，不能只看报名返回值。
- B-AC-2.3 已核对，无改动（09:32）。截止时刻整点算截止、截止前 1 秒还能报，两侧都要判。

**反盖章**：逐条核对后确认 AI 未脑补，理由是 4 条 Then 都能在 PRD §6 对应编号的 Then 里找到原句（状态、人数、提示文案），接口路径与错误码属于闸门允许补充的入口形态，且没有新增 PRD 之外的功能。

### B2 本轮我的判断

- **AI 最可能脑补的一处是**：把「已关闭」的分支也塞进本轮 AC-2.3（关闭报名是迭代 3 的 AC-1.4），或者把 `activity_full` 当成永久的错误码。逐条核对后确认 AI 未脑补：A1/A2 已写明本轮只验「已截止」分支，`activity_full` 只是迭代 3 之前的临时行为。
- **我特意加严的一条是**：AC-2.3 的 Given 把「截止前 1 秒」也纳入验证——本以为只要验截止后被拒，实际发现如果不验另一侧，`isRegistrationClosed` 永远返回 true 也能过测试。

### B3 批准

<!-- gate-approval: 由 /approve 命令写入，学生勿手动编辑 -->

---

## 开工前自检（学生做，AI 只读）

- [x] A1 每个场景都是独立一段、六行齐全
- [x] A1 每条 Then 都是机器能判的，没有 L1 混进来
- [x] A1 每条都指到了测试文件
- [x] A2 每一行都写了「谁的什么需求没被满足」
- [x] A3 写了变异方法和预期变红的场景编号
- [x] B1 每个 `B-AC-n.m` 都有判断与理由
- [x] B2 写清了 AI 可能脑补的一处
- [x] 批准标记由 `node tools/approve.mjs 2 --by 江旭丰` 生成，与 A 区内容匹配

<!-- gate-approval v1 h:85b83b93d7a3d9a5 t:2026-12-29 09:50 by:江旭丰 -->
