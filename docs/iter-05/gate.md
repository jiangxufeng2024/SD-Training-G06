# 迭代 5 · 判据闸门（半天 5 / 第 3 个开发轮）

## A · AI 起草

### A0 本轮取自哪些用户故事

- 本轮故事：US-2《同学报名与满员候补》（重复报名、两人同时抢最后 1 个名额）
- 本轮场景：AC-2.2、AC-2.7（共 2 条，照抄 PRD §6 编号）
- 一句话：把「同一同学对同一活动只保留 1 条记录、重复提交返回 409」和「两人同时抢最后 1 个名额恰好 1 人已报名、1 人候补 1 号且不超容量」立住；并发正确性用 `db.transaction(...).immediate()`（`BEGIN IMMEDIATE`）把「查重 → 查已报名数 → 写入」包成一个事务。
- 本轮不碰：取消递补（AC-3.1）、每人限报 2 场（AC-2.4）、我的报名记录（AC-4.3）——迭代 6 补。
- **红证据豁免（全组提前说明）**：AC-2.7 在迭代 2 的同步实现下就已经通过（better-sqlite3 同步 API + Node 单线程，两条 `Promise.all` 报名天然串行），**无法先红**；本轮对它改用「绿色 + 两处变异」证明断言有效，在 `evidence.md` 里按课程机制写 `red waived` 并写明理由。AC-2.2 有真实红（迭代 2 实现下重复报名撞 `UNIQUE` 返回 500 而非 409）。
- 灰区决定（PRD §11 开放问题 5）：**已取消后再次报名同一活动 → 拒绝**，返回 409 `already_registered`、`message` 含「已报名该活动」；理由是表上 `UNIQUE (activity_id, member_id)` 保证同一同学同一活动至多 1 条记录，且 AC-2.2 的「仍只有 1 条记录」继续成立。若要允许重新报名，须新增场景并在迭代 6 前改这里。

### A1 判据（一个场景一段）

#### AC-2.2　重复报名被拒

- **类型**：异常
- **Given**：同学 A（`member-a`）已报名活动「迎新晚会」（容量 30，状态 confirmed）；另有一个活动「小型沙龙」（容量 1）A 已报名、同学 B（`member-b`）已在候补（序号 1）
- **When**：A 再次向 `POST /api/activities/1/registrations` 提交 `{}`；B 再次向 `POST /api/activities/2/registrations` 提交 `{}`
- **Then**：两次都返回 409，`reason = already_registered`、`message` 含「已报名该活动」；「迎新晚会」的名单仍只有 A 的 1 条记录、`confirmedCount = 1`、`waitlistCount = 0`；「小型沙龙」的名单仍为 2 条（A 已报名、B 候补序号 1）、`confirmedCount = 1`、`waitlistCount = 1`
- **级别**：L3
- **测试**：tests/iter05.test.ts:77

#### AC-2.7　两人同时抢最后 1 个名额

- **类型**：边界（并发）
- **Given**：活动「迎新晚会」容量 30、已报名 29 人（`seed-1`…`seed-29`）；同学 A、B 都已登录、都未报名、有效报名都未满 2 场
- **When**：A、B 同时（`Promise.all` 两个请求并发发出）向 `POST /api/activities/1/registrations` 提交 `{}`
- **Then**：两个请求都返回 201；两人的 `status` 排序后恰为 `['confirmed', 'waitlisted']`；候补者的 `waitlistSeq = 1`，已报名者的 `waitlistSeq = null`；活动 `confirmedCount = 30` 且 ≤ `capacity`、`waitlistCount = 1`；组织者名单共 31 条（29 个种子 + 2 人），其中 A、B 各 1 条（总记录恰 2 条）、`confirmed` 恰 30 条
- **级别**：L3
- **测试**：tests/iter05.test.ts:121

**本轮不变式**：同一 `(activity_id, member_id)` 永远只有 1 条记录（应用层 409 + 数据库 `UNIQUE` 双保险）；任何时刻 `confirmedCount ≤ capacity`；候补序号在同一活动内唯一且从 1 起连续；被拒绝的重复报名不改任何计数。

### A2 本轮不做什么

| 砍掉的 | 谁的什么需求这轮没被满足 |
|---|---|
| 取消报名与候补自动递补（AC-3.1） | 已报名者这轮还不能取消，候补同学只能等线下处理（迭代 6 补，且取消会让候补序号出现空位，必须在同一事务里重排） |
| 每人限报 2 场（AC-2.4）与我的报名记录（AC-4.3） | 同学这轮可以报超过 2 场，也查不了自己的记录（迭代 6 补） |
| 真正的多进程/多连接并发压测 | 本轮只验同一进程内两个并发请求；跨进程 SQLite 锁竞争不验（课程范围外） |

### A2b 新增场景申请（本轮无）

| 想补的情况 | 为什么 PRD 当时没想到 | 建议编号 | 学生确认 |
|---|---|---|---|
| （无） | | | |

### A3 反向验证（变异）

- 变异点 1：`src/domain/activity-service.ts` 的 `register` 去掉重复报名检查 `if (this.findRegistration(activityId, memberId)) throw ...`。
  - 预期：AC-2.2 变红（重复报名撞 `UNIQUE` 返回 500 而不是 409）；还原后变绿。
- 变异点 2：`src/domain/activity-service.ts` 的 `register` 容量判断 `activity.confirmedCount >= activity.capacity` 改成 `>`（off-by-one）。
  - 预期：AC-2.7 变红（两人都写 confirmed，`confirmedCount = 31 > 30`、status 排序不等于 `['confirmed','waitlisted']`）；还原后变绿。
- 变异点 3：`src/domain/activity-service.ts` 的 `register` 里重复检查的条件 `this.findRegistration(activityId, memberId)` 改成 `this.findRegistration(activityId, 'nobody')`（等于查重永远查不到）。
  - 预期：AC-2.2 变红（同上 500）；还原后变绿。

---

## B · 学生审核

### B1 逐条批注

- B-AC-2.2 已核对，无改动（10:22）。两个场景（已报名重复、候补中重复）都要验，且要回读名单条数与两个计数。
- B-AC-2.7 已核对，无改动（10:23）。「总记录恰 2 条」我确认是指 A、B 两人各自的记录数，不是全活动 31 条——A1 里已经写清「名单共 31 条，其中 A、B 各 1 条」，不会误判。

**反盖章**：逐条核对后确认 AI 未脑补，理由是两条 Then 都能在 PRD §6 对应编号找到（409/「已报名该活动」/1 条记录；恰好 1 人已报名 + 1 人候补序号 1 + 不超容量），红豁免与已取消灰区都已在本轮 A0 写明，未新增 PRD 之外功能。

### B2 本轮我的判断

- **AI 最可能脑补的一处是**：把「总记录恰好 2 条」误写成「全活动只有 2 条」（那会把 29 个种子也算错），或者把 AC-2.7 的并发测试写成串行调用两次。逐条核对后确认 A1 已澄清为「A、B 各 1 条、名单共 31 条」并用 `Promise.all` 并发发出。
- **我特意加严的一条是**：AC-2.7 增加「`confirmed` 恰 30 条」与「`confirmedCount ≤ capacity`」——本以为断言两人的状态就够了，实际发现如果两人都变成 confirmed，状态排序断言也能红，但若只断言「至少 1 人已报名」就漏了超员；所以把总数断言补上。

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
- [x] 批准标记由 `node tools/approve.mjs 5 --by 江旭丰` 生成，与 A 区内容匹配

<!-- gate-approval v1 h:2604176bc3db929c t:2026-12-29 09:57 by:江旭丰 -->
