# 迭代 6 · 判据闸门（半天 6 / 第 4 个开发轮）

## A · AI 起草

### A0 本轮取自哪些用户故事

- 本轮故事：US-2《同学报名与满员候补》（每人限报 2 场）、US-3《取消报名与自动递补》、US-4《查看名单与我的报名记录》（我的报名记录）
- 本轮场景：AC-2.4、AC-3.1、AC-4.3（共 3 条，照抄 PRD §6 编号）
- 一句话：把「有效报名（已报名 + 候补中，已取消不算）最多 2 场」与「已报名者取消 → 候补第 1 名自动递补为已报名、后续候补序号前移」这两个相互影响的规则收口，并给同学「我的报名记录」查询口。
- 本轮不碰：已完成的前 12 条 AC 只做回归不重写；通知提醒 / 导出统计（PRD §9 已砍的 AC-5.1、AC-5.2）不做。
- 新增接口与规则：
  - `POST /api/activities/:id/cancel`：仅 `member`（否则 403 `forbidden`）；未报名或已取消 → 404 `registration_not_found`；取消成功返回 200 + 该条记录（`status = cancelled`、`waitlistSeq = null`）。
  - `GET /api/me/registrations`：仅 `member`（否则 403 `forbidden`）；返回 `{ items }`，每条含 `activityId`、`activityTitle`、`status`、`waitlistSeq`，只含本人记录（含已取消，按记录 id 升序）。
  - 报名检查顺序（AC-2.2 / AC-2.3 / AC-2.4 同时成立）：**截止/关闭 → 重复报名 → 每人限报 2 场 → 名额/候补**；限报只数 `confirmed + waitlisted`，`cancelled` 不算。
  - 取消递补：在同一个 `IMMEDIATE` 事务里把该记录置 `cancelled`；若它原来是 `confirmed` 且有候补，取候补序号最小者置 `confirmed`（`waitlist_seq = NULL`）；最后把剩余 `waitlisted` 按序号升序重排为 1..n。
- 灰区（沿用迭代 5 决定）：已取消后再次报名同一活动仍被拒 409 `already_registered`（`UNIQUE(activity_id, member_id)`，同一同学同一活动至多 1 条记录）；限报 2 场把候补中算在内（PRD §11 第 4 条暂定口径）；已取消后取消第二次返回 404 `registration_not_found`。

### A1 判据（一个场景一段）

#### AC-2.4　有效报名达 2 场后报第 3 场被拒

- **类型**：边界
- **Given**：同学 A 已有 2 场有效报名——「活动一」（容量 5）状态 `confirmed`、「活动二」（容量 1，B 已占）状态 `waitlisted` 序号 1；「活动三」（容量 5）尚有名额、未截止
- **When**：A 向 `POST /api/activities/3/registrations` 提交 `{}`
- **Then**：返回 409，`reason = registration_limit`、`message` 含「最多同时报 2 场」；「活动三」`confirmedCount = 0`、`waitlistCount = 0`；A 的 `GET /api/me/registrations` 仍返回 2 条（状态为 `confirmed` 与 `waitlisted` 各 1 条）；随后 A 取消「活动二」（200，`cancelled`），再报「活动三」返回 201、`status = confirmed`（已取消的不占限额）
- **级别**：L3
- **测试**：tests/iter06.test.ts:91

#### AC-3.1　已报名者取消后候补第 1 名自动递补

- **类型**：分支
- **Given**：活动「迎新晚会」容量 30、已报名 30 人（`seed-1`…`seed-29` + A）；候补队列为 B（序号 1）、C（序号 2）
- **When**：A 向 `POST /api/activities/1/cancel` 提交 `{}`
- **Then**：返回 200，`registration.memberId = member-a`、`status = cancelled`、`waitlistSeq = null`；活动 `confirmedCount = 30`、`waitlistCount = 1`；组织者名单共 31 条且不含 `member-a`，其中 B 为 `confirmed` 且 `waitlistSeq = null`、C 为 `waitlisted` 且 `waitlistSeq = 1`，`confirmed` 恰 30 条、`waitlisted` 恰 1 条
- **级别**：L3
- **测试**：tests/iter06.test.ts:129

#### AC-4.3　同学查看自己的报名记录

- **类型**：正常
- **Given**：同学 A 报名了 2 场活动：1 场已报名（活动一，`confirmed`）、1 场候补中（活动二，`waitlisted` 序号 1）；同学 B 也有 2 条记录（活动二 `confirmed`、活动三 `confirmed`）
- **When**：A 向 `GET /api/me/registrations` 发起请求
- **Then**：返回 200；`items` 恰有 2 条且每条 `memberId = member-a`；活动一那条 `activityTitle = 活动一`、`status = confirmed`、`waitlistSeq = null`；活动二那条 `activityTitle = 活动二`、`status = waitlisted`、`waitlistSeq = 1`；响应 JSON 不含 `member-b`
- **级别**：L2
- **测试**：tests/iter06.test.ts:165

**本轮不变式**：任一同学 `confirmed + waitlisted` 记录数 ≤ 2；同一活动 `confirmedCount ≤ capacity` 恒成立；候补序号在同一活动内唯一且从 1 起连续（每次取消后重排）；取消只影响本人那一条与被递补者，不触碰其他活动。

### A2 本轮不做什么

| 砍掉的 | 谁的什么需求这轮没被满足 |
|---|---|
| 活动开始前提醒（AC-5.1）与导出统计（AC-5.2） | 已报名者收不到提醒、组织者活动后只能手工数记录（PRD §9 已列，不在 4 轮容量内） |
| 已关闭活动上的取消与递补 | 组织者关闭报名后，已报名者仍可取消（取消不受 `closed` 限制），但新报名一律被拒；PRD 未要求关闭后清退候补，本轮不做 |
| 跨进程并发与压测 | 只在单进程内验证（见迭代 5 retro 遗留风险），跨连接 SQLite 锁竞争不验 |
| 已取消后重新报名同一活动 | 仍被拒 409 `already_registered`（迭代 5 灰区决定，本轮不改） |

### A2b 新增场景申请（本轮无）

| 想补的情况 | 为什么 PRD 当时没想到 | 建议编号 | 学生确认 |
|---|---|---|---|
| （无） | | | |

### A3 反向验证（变异）

- 变异点 1：`src/domain/activity-service.ts` 的 `register` 限报判断 `>= this.limits.maxActiveSignupsPerMember` 改成 `>`（off-by-one）。
  - 预期：AC-2.4 变红（第 3 场被放行返回 201）；还原后变绿。
- 变异点 2：`src/domain/activity-service.ts` 的 `cancel` 去掉「候补第 1 名自动递补」那段（不把 `first` 置为 `confirmed`）。
  - 预期：AC-3.1 变红（B 仍为 `waitlisted`、`confirmedCount = 29`）；还原后变绿。
- 变异点 3：`src/domain/activity-service.ts` 的 `cancel` 去掉 `this.renumberWaitlist(activityId)` 调用。
  - 预期：AC-3.1 变红（C 的 `waitlistSeq` 仍为 2，期望 1）；还原后变绿。
- 变异点 4：`src/domain/activity-service.ts` 的 `listMyRegistrations` SQL 把 `WHERE r.member_id = ?` 改成 `WHERE r.member_id <> ?`。
  - 预期：AC-4.3 变红（返回别人的记录、不含 A 自己的）；还原后变绿。

---

## B · 学生审核

### B1 逐条批注

- B-AC-2.4 已核对，无改动（10:01）。「1 场已报名 + 1 场候补中」的 Given 要真的造出来（活动二容量 1 先让 B 占掉），并且要验「取消一场后第 3 场能报上」——否则「已取消不算」测不到。
- B-AC-3.1 已核对，无改动（10:02）。B 变已报名、C 序号变 1、已报名仍 30 三件事都要从名单回读；名单里不能再出现 A。
- B-AC-4.3 已核对，无改动（10:02）。只断言条数不够，要逐条断言活动名、状态、候补序号，并断言整个响应不含 `member-b`。

**反盖章**：逐条核对后确认 AI 未脑补，理由是 3 条 Then 都能在 PRD §6 对应编号找到原句（409「最多同时报 2 场」/ 3 条记录状态 / 2 条自己的记录含活动名与序号），检查顺序与灰区口径已在 A0 写明，未新增 PRD 之外功能。

### B2 本轮我的判断

- **AI 最可能脑补的一处是**：把「每人限报 2 场」写成只数 `confirmed`（漏掉候补中），或者把它放在重复报名检查之前导致「已报名再报名」报成限报而不是「已报名该活动」。逐条核对后确认 AI 未脑补：A0 已写明顺序为 截止 → 重复 → 限报 → 名额，且限报只数 `confirmed + waitlisted`。
- **我特意加严的一条是**：AC-2.4 的尾巴加了「取消候补中的活动二后再报活动三 → 201 confirmed」——本以为验完被拒就够了，实际发现如果不验已取消后能再报，「已取消不算限额」就只写在注释里、没有可判证据。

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
- [x] 批准标记由 `node tools/approve.mjs 6 --by 袁慧恩` 生成，与 A 区内容匹配

<!-- gate-approval v1 h:64c48625d3bb324f t:2026-12-29 10:00 by:袁慧恩 -->
