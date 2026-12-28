# 迭代 3 · 判据闸门（半天 3 / 第 2 个开发轮）

## A · AI 起草

### A0 本轮加什么

- 本轮故事：US-3《管理员审批借阅申请》
- 本轮场景：AC-3.1、AC-3.2、AC-3.3（共 3 条）
- 一句话：把「待审批 → 借出中（应还日期 = 审批当日 + 30 天）」与「待审批 → 已驳回（原因留痕、可借数 +1）」两条状态流转打通，并把「非管理员审批 → 403 无权限」立住。
- 本轮不碰：归还/续借（迭代 5）；按状态筛选、分页、overdue 字段（迭代 6）。对已处理记录再次审批的实现返回 409 invalid_state，但本轮 3 条 AC 不单独测它（见 A2b）。

### A1 场景明细

#### AC-3.1　管理员审批通过

- **类型**：正常
- **级别**：L2
- **Given**：固定时钟 2026-12-01T10:00:00Z；管理员 M（`x-user-id: admin-m`）已录入 1 本馆藏 1 册的《软件工程导论》；读者 A 已借阅该书，记录 #1 为 pending；管理员 M 已登录（`x-user-role: admin`）
- **When**：M 调用 `POST /api/borrows/1/approve`（空体 `{}`）
- **Then**：返回 200；`record.status = borrowed`、`record.approvedBy = admin-m`、`record.dueDate = 2026-12-31`（审批当日 2026-12-01 往后 30 天）；`GET /api/borrows`（读者 A 身份）第 1 条 status 为 borrowed、dueDate 为 2026-12-31
- **测试**：tests/iter03.test.ts:52

#### AC-3.2　管理员驳回申请

- **类型**：分支
- **级别**：L2
- **Given**：固定时钟 2026-12-01T10:00:00Z；管理员 M 已录入 1 本馆藏 1 册的图书；读者 A 已借阅，记录 #1 为 pending，图书可借数为 0；管理员 M 已登录
- **When**：M 调用 `POST /api/borrows/1/reject`，体 `{ "reason": "馆藏维修" }`
- **Then**：返回 200；`record.status = rejected`、`record.rejectReason = 馆藏维修`、`record.approvedBy = admin-m`；随后 `GET /api/books?isbn=9787111000001` 的 `availableCopies = 1`（由 0 加 1）
- **测试**：tests/iter03.test.ts:72

#### AC-3.3　非管理员审批被拒

- **类型**：异常
- **级别**：L3
- **Given**：固定时钟 2026-12-01T10:00:00Z；管理员 M 已录入 1 本馆藏 1 册的图书；读者 A 已借阅，记录 #1 为 pending；读者 A 已登录（`x-user-id: reader-a`、`x-user-role: reader`）
- **When**：A 以自己的身份调用 `POST /api/borrows/1/approve`
- **Then**：返回 403，`reason = forbidden`，`message` 含「无权限」；`GET /api/borrows`（A 身份）第 1 条 status 仍为 pending
- **测试**：tests/iter03.test.ts:92

**本轮不变式**：审批通过/驳回只能发生在 status=pending 的记录上；`approvedBy` 只能写入当前管理员身份；驳回时 `available_copies` 只加 1 且不超过 `total_copies`；审批通过不改变可借数（申请时已预占）。

### A2 本轮不做什么

- 不做归还、续借（迭代 5）
- 不做按状态筛选、分页、overdue（迭代 6）
- 不做管理员替读者归还、不做审批后的撤销（PRD 权限矩阵：不能替读者归还）
- 不做登录与密码（仍按请求头识别角色）

### A2b 灰区

- **重复审批（对非 pending 记录再次 approve/reject）**：本轮实现返回 409 `invalid_state` + 消息「该记录不是待审批，不能审批」；不单独写 AC 测试，统一由迭代 5 的 AC-4.2 测「状态不允许」分支（同一套 invalid_state 语义）。
- **驳回原因是否必填**：PRD GWT 写了「驳回并填写原因」，本轮按必填处理（空/缺 reason 返回 400 `validation_error`，message「驳回原因不能为空」）。不新增 AC。
- **审批人字段**：通过/驳回都写 `approvedBy = 当前管理员 id`。

### A3 变异计划（反向验证）

- 变异点 1：`src/domain/library.ts` 的 `approveBorrow` 里 `addDays(today, this.config.loanDays)` 改成 `addDays(today, this.config.loanDays - 1)`。
  - 预期：AC-3.1 变红（dueDate 变 2026-12-30）；改回后变绿。
- 变异点 2：`src/domain/library.ts` 的 `rejectBorrow` 里 `available_copies = available_copies + 1` 改成 `+ 0`。
  - 预期：AC-3.2 变红（可借数仍为 0）；改回后变绿。
- 变异点 3：`src/app.ts` 审批路由里 `if (actor.role !== 'admin')` 改成 `if (actor.role !== 'admin' && actor.role !== 'reader')`（放行读者）。
  - 预期：AC-3.3 变红（返回 200 而不是 403）；改回后变绿。
- 记录方式：`node tools/spot-check.mjs --iter 3` 抽验单 + `evidence.md` 的 mutation 标记。

## B · 学生审核

### B1 逐条批注

- B-AC-3.1 已核对，无改动（21:40）
- B-AC-3.2 已核对，无改动（21:41）
#### B-AC-3.3
- **判断**：改
- **我改了什么**：把口径写成「403 + reason=forbidden + message 含『无权限』+ 记录仍 pending」
- **为什么**：只写「被拒」分不清 401（没登录）和 403（登录了但角色不对），这条 AC 测的正是越权，必须能区分

### B2 本轮我的判断

- 三条场景都来自 `docs/grill/group-06-grill-20261228-2105-...md` 的 decisions（AC-3.1/3.2/3.3），没有新增需求。
- 灰区 1（重复审批）：同意 AI 的「返回 409 invalid_state、不单独设 AC」的处理，理由是迭代 5 的 AC-4.2（重复归还被拒）会测到同一套状态不符分支，本轮不必多写一条 PRD 里没有的 AC。
- 灰区 2（驳回原因必填）：同意按必填实现，因为 AC-3.2 的 When 写了「并填写原因」。
- 由袁慧恩（本轮判据岗）复核 AC-3.1/3.2 的 Given 与 decisions 一致；最危险的是审批通过后的 dueDate 计算（跨月），已要求 A3 变异点 1 专门打它。

### B3 批准

> 判据岗签字：袁慧恩　2026-12-28 21:42
> （签字行由 `node tools/approve.mjs 3 --by 袁慧恩` 生成，绑定 A 区摘要）

<!-- gate-approval v1 h:b6b1267d52d2a3a1 t:2026-12-28 21:37 by:袁慧恩 -->
