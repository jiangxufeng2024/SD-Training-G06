# 迭代 3 · 判据闸门（半天 3 / 第 2 个开发轮）

## A · AI 起草

### A0 本轮取自哪些用户故事

- 本轮故事：US-1《发布与关闭活动》（关闭报名 + 越权拒绝）、US-2《同学报名与满员候补》（满员进候补、候补排序）、US-4《查看名单与我的报名记录》（完整名单 + 同学越权）
- 本轮场景：AC-1.3、AC-1.4、AC-2.5、AC-2.6、AC-4.1、AC-4.2（共 6 条，照抄 PRD §6 编号）
- 一句话：把「满员后报名进候补（序号从 1 起按先后递增）」和「组织者才能关闭报名、看完整名单」这条完整闭环立住；同时把上一轮临时返回 409 `activity_full` 的满员分支替换为候补队列。
- 本轮不碰：重复报名与并发抢名额（迭代 4）、取消递补与每人限报 2 场（迭代 5/6）、我的报名记录（迭代 6）。
- 新增接口与权限（权限矩阵来自 PRD §3）：
  - `POST /api/activities/:id/close`：仅 `organizer`，否则 403 `forbidden`、`message` 含「无权限」；关闭成功后 `status = closed`。
  - `GET /api/activities/:id/registrations`：仅 `organizer`，否则 403 `forbidden`、`message` 含「无权限」，响应体不含 `items` 字段；组织者拿到 `{ items }`（已报名在前、候补按序号在后，不含已取消）。
  - `POST /api/activities` 补角色校验：仅 `organizer`，`member` 调用返回 403 `forbidden`。
  - `POST /api/activities/:id/registrations` 补角色校验：仅 `member`，`organizer` 调用返回 403 `forbidden`（权限矩阵「组织者不能替同学报名」）。
- 候补序号规则：`waitlist_seq` = 该活动候补队列当前最大序号 + 1，空队列为 1；已报名者不占序号（`waitlistSeq = null`）。

### A1 判据（一个场景一段）

#### AC-1.3　同学发布或关闭活动被拒

- **类型**：异常
- **Given**：组织者已登录，已发布 1 个活动「迎新晚会」（报名中）；同学 A（`x-user-id: member-a`、`x-user-role: member`）已登录
- **When**：A 向 `POST /api/activities` 提交新活动 `{ title: "同学偷发的活动", capacity: 10, deadline: "2026-12-31T18:00:00+08:00" }`；A 再向 `POST /api/activities/1/close` 提交 `{}`
- **Then**：两次请求都返回 403，`reason = forbidden`、`message` 含「无权限」；`GET /api/activities` 仍只有 1 条、`title = 迎新晚会`、`status = open`
- **级别**：L3
- **测试**：tests/iter03.test.ts:83

#### AC-1.4　组织者关闭报名成功

- **类型**：分支
- **Given**：组织者已登录；活动「迎新晚会」状态为报名中，当前时间在截止时间之前
- **When**：组织者向 `POST /api/activities/1/close` 提交 `{}`
- **Then**：返回 200，`activity.status = closed`；`GET /api/activities` 中该活动 `status = closed`；随后同学 A 报名该活动返回 409、`reason = registration_closed`、`message` 含「已关闭」，且该活动 `confirmedCount = 0`、`waitlistCount = 0`（不产生记录）
- **级别**：L2
- **测试**：tests/iter03.test.ts:107

#### AC-2.5　满员时报名进入候补

- **类型**：分支
- **Given**：活动「迎新晚会」容量 30、已报名 30 人、候补 0 人；同学 B（`member-b`）未报名且有效报名未满 2 场；当前未过截止时间
- **When**：B 向 `POST /api/activities/1/registrations` 提交 `{}`
- **Then**：返回 201；`registration.status = waitlisted`、`waitlistSeq = 1`、`memberId = member-b`；`GET /api/activities` 中该活动 `confirmedCount = 30`、`waitlistCount = 1`
- **级别**：L2
- **测试**：tests/iter03.test.ts:130

#### AC-2.6　候补按报名先后编号

- **类型**：分支
- **Given**：活动「迎新晚会」容量 30、已报名 30 人；同学 B 已候补（序号 1）
- **When**：同学 C（`member-c`）向 `POST /api/activities/1/registrations` 提交 `{}`
- **Then**：返回 201；C 的 `status = waitlisted`、`waitlistSeq = 2`；`GET /api/activities` 中该活动 `confirmedCount = 30`、`waitlistCount = 2`；组织者查看名单时 B 仍为 `waitlisted` 且 `waitlistSeq = 1`（序号不变）
- **级别**：L3
- **测试**：tests/iter03.test.ts:148

#### AC-4.1　组织者查看完整名单

- **类型**：正常
- **Given**：活动「迎新晚会」已报名 30 人、候补 2 人（B 序号 1、C 序号 2）；组织者已登录
- **When**：组织者向 `GET /api/activities/1/registrations` 发起请求
- **Then**：返回 200；`items` 恰好 32 条；其中 `status = confirmed` 30 条且 `waitlistSeq` 均为 `null`，`status = waitlisted` 2 条且按 `[member-b, 1]`、`[member-c, 2]` 排列；`items` 中每条状态只能是 `confirmed` 或 `waitlisted`（不含已取消）
- **级别**：L2
- **测试**：tests/iter03.test.ts:176

#### AC-4.2　同学查看完整名单被拒

- **类型**：异常
- **Given**：活动「迎新晚会」有 32 条报名/候补记录（30 已报名 + 2 候补）；同学 A 已登录
- **When**：A 向 `GET /api/activities/1/registrations` 发起请求
- **Then**：返回 403，`reason = forbidden`、`message` 含「无权限」；响应体没有 `items` 字段，且整个响应 JSON 不含 `member-b`（不泄露他人报名信息）
- **级别**：L3
- **测试**：tests/iter03.test.ts:202

**本轮不变式**：满员后新报名只写 `waitlisted` 行、不增加 `confirmed` 行，`confirmedCount` 始终 ≤ `capacity`；同一活动内候补序号唯一且从 1 起连续；越权请求（`member` 调发布/关闭/名单，`organizer` 调报名）一律 403 且不改任何一行数据。

### A2 本轮不做什么

| 砍掉的 | 谁的什么需求这轮没被满足 |
|---|---|
| 重复报名拒绝（AC-2.2）与并发抢名额（AC-2.7） | 同一同学重复提交这轮会撞唯一约束返回 500（不是 409）；两人同时抢最后 1 个名额的正确性这轮靠单线程同步写保证，但没有专门测试（迭代 4 补） |
| 取消报名与自动递补（AC-3.1） | 已报名者这轮还不能取消，候补队列只能等组织者线下处理（迭代 6 补） |
| 每人限报 2 场（AC-2.4）与我的报名记录（AC-4.3） | 同学这轮可以报超过 2 场，也查不了自己的记录（迭代 6 补） |
| 已关闭后已存在的候补/报名处理 | 关闭后只拒绝「新报名」，已报名与候补记录保持原状（PRD 未要求清退，迭代 6 的取消递补也不碰关闭后的队列） |

### A2b 新增场景申请（本轮无）

| 想补的情况 | 为什么 PRD 当时没想到 | 建议编号 | 学生确认 |
|---|---|---|---|
| （无） | | | |

### A3 反向验证（变异）

- 变异点 1：`src/domain/activity-service.ts` 的 `register` 里满员分支的候补序号 `nextWaitlistSeq(seqs)` 改成常量 `1`。
  - 预期：AC-2.6 变红（C 的 `waitlistSeq` 期望 2 实得 1）；还原后变绿。
- 变异点 2：`src/domain/activity-service.ts` 的 `register` 里满员分支写入状态 `'waitlisted'` 改成 `'confirmed'`。
  - 预期：AC-2.5 变红（期望 `waitlisted` 实得 `confirmed`）；还原后变绿。
- 变异点 3：`src/app.ts` 的 `GET /api/activities/:id/registrations` 去掉 `actor.role !== 'organizer'` 的 403 判断。
  - 预期：AC-4.2 变红（期望 403 实得 200）；还原后变绿。
- 变异点 4：`src/app.ts` 的 `POST /api/activities/:id/close` 去掉 `actor.role !== 'organizer'` 的 403 判断。
  - 预期：AC-1.3 变红（同学关闭成功返回 200）；还原后变绿。

---

## B · 学生审核

### B1 逐条批注

- B-AC-1.3 已核对，无改动（10:06）。补一句：除了「发布被拒」还要断言关闭被拒，两条路都要 403 且列表不变。
- B-AC-1.4 已核对，无改动（10:06）。关闭后要真的再报一次名确认 409，不能只看状态字段。
- B-AC-2.5 已核对，无改动（10:07）。满员后进候补不能占已报名名额，`confirmedCount` 必须仍是 30。
- B-AC-2.6 已核对，无改动（10:07）。B 的 1 号不能被 C 的报名挤掉，要从名单里回读 B 的序号。
- B-AC-4.1 已核对，无改动（10:08）。32 条、30 已报名带 `waitlistSeq=null`、2 条候补带序号，三样都要断言。
- B-AC-4.2 已核对，无改动（10:08）。不能只断言 403，还要断言响应里没有 `items`、没有他人 id。

**反盖章**：逐条核对后确认 AI 未脑补，理由是 6 条 Then 都能在 PRD §6 对应编号的 Then 里找到原句（403/无权限、closed、waitlisted+序号、32 条、不泄露），权限矩阵与 PRD §3 完全一致，没有新增 PRD 之外的功能；接口路径与错误码是闸门允许补齐的入口形态。

### B2 本轮我的判断

- **AI 最可能脑补的一处是**：把「满员后报名」写成返回 409 而不是 201 候补记录，或者把候补序号从 0 开始。逐条核对后确认 AI 未脑补：A1 已写明序号从 1 起、创建候补记录返回 201，与 PRD AC-2.5 的 Then 一致。
- **我特意加严的一条是**：AC-4.2 加了「整个响应 JSON 不含 `member-b`」——本以为断言 403 就够了，实际发现 403 的响应体里如果顺手带了名单也测不出来，所以把「不泄露」落成可判的字符串断言。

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
- [x] 批准标记由 `node tools/approve.mjs 3 --by 袁慧恩` 生成，与 A 区内容匹配

<!-- gate-approval v1 h:cd15d24f5145b4fc t:2026-12-29 09:54 by:袁慧恩 -->
