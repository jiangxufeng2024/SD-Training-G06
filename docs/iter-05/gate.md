# 迭代 5 · 判据闸门（半天 5 / 第 3 个开发轮）

## A · AI 起草

### A0 本轮加什么

- 本轮故事：US-4《读者归还与续借》
- 本轮场景：AC-4.1、AC-4.2、AC-4.3、AC-4.4（共 4 条）
- 一句话：把「借出中 → 已归还（可借数 +1）」和「借出中 → 续借一次（应还日期 +30 天、续借次数 =1）」两条状态流转打通，并把「重复归还被拒」「第二次续借被拒」两个边界立住。
- 本轮不碰：按状态筛选、分页、overdue 字段（迭代 6）；图书删除、管理员代还（PRD 权限矩阵：管理员不能替读者归还）。

### A1 场景明细

#### AC-4.1　归还借出中的图书成功

- **类型**：正常
- **级别**：L2
- **Given**：固定时钟 2026-12-01T10:00:00Z；管理员 M 已录入 1 种馆藏 2 册的《软件工程导论》；读者 A 已借阅并已被审批通过（记录 #1 为 borrowed，图书可借数为 1）；读者 A 已登录
- **When**：A 调用 `POST /api/borrows/1/return`（空体 `{}`）
- **Then**：返回 200；`record.status = returned`、`record.returnedAt` 非空；随后 `GET /api/books?isbn=9787111000001` 的 `availableCopies = 2`（由 1 变 2）
- **测试**：tests/iter05.test.ts:64

#### AC-4.2　重复归还已归还的记录被拒

- **类型**：异常
- **级别**：L3
- **Given**：固定时钟 2026-12-01T10:00:00Z；馆藏 2 册的《软件工程导论》已被读者 A 借出并审批通过（记录 #1 为 borrowed，可借数 1）；A 已成功归还该记录一次（status=returned，可借数 2）
- **When**：A 再次调用 `POST /api/borrows/1/return`
- **Then**：返回 409，`reason = invalid_state`，`message` 含「该记录不是借出中」；`GET /api/borrows`（A 身份）第 1 条 status 仍为 returned；`GET /api/books` 的 `availableCopies` 仍为 2
- **测试**：tests/iter05.test.ts:80

#### AC-4.3　首次续借成功

- **类型**：正常
- **级别**：L2
- **Given**：固定时钟 2026-12-01T10:00:00Z；馆藏 1 册的《软件工程导论》已被读者 A 借出并审批通过（记录 #1 为 borrowed，dueDate=2026-12-31，renewCount=0）
- **When**：时钟拨到 2026-12-15T10:00:00Z，A 调用 `POST /api/borrows/1/renew`（空体 `{}`）
- **Then**：返回 200；`record.dueDate = 2027-01-30`（2026-12-31 延后 30 天）；`record.renewCount = 1`
- **测试**：tests/iter05.test.ts:99

#### AC-4.4　第二次续借被拒

- **类型**：边界
- **级别**：L3
- **Given**：固定时钟 2026-12-01T10:00:00Z；馆藏 1 册的《软件工程导论》已被读者 A 借出并审批通过（记录 #1 为 borrowed，dueDate=2026-12-31）；A 已在 2026-12-15 首次续借成功（dueDate=2027-01-30，renewCount=1）
- **When**：时钟拨到 2026-12-20T10:00:00Z，A 再次调用 `POST /api/borrows/1/renew`
- **Then**：返回 409，`reason = renew_limit`，`message` 含「每本只能续借 1 次」；`GET /api/borrows`（A 身份）第 1 条 `renewCount = 1`、`dueDate = 2027-01-30` 不变
- **测试**：tests/iter05.test.ts:115

**本轮不变式**：归还只在 borrowed 状态生效，且 `available_copies` 每次归还最多 +1、不超过 `total_copies`；续借只在 borrowed 状态生效，`renewCount` 最多加到 1（`maxRenewals`）；任何被拒绝的归还/续借不得改变 `borrow_records` 或 `books`。

### A2 本轮不做什么

- 不做按状态筛选、分页、overdue 字段（迭代 6）
- 不做逾期罚款与支付（PRD §9 砍掉）
- 不做管理员代还（PRD §3 权限矩阵：管理员不能替读者归还）
- 不做续借次数重置、不做续借历史表

### A2b 灰区

- **逾期后能否续借**：PRD §11 开放问题 #2 的临时口径为「不能」；本轮实现：已逾期（今天晚于 dueDate）续借返回 409 `overdue` +「已逾期，不能续借」，不新增 AC、不单测（本轮 4 条 AC 只测未逾期续借与二次续借）。
- **非本人归还/续借**：本轮实现：`readerId` 不匹配返回 403 `forbidden` +「无权限：只能操作自己的借阅记录」，不新增 AC（权限矩阵的总口径，由 AC-3.3 同类的越权断言思路覆盖）。
- **归还时是否校验 bookId 归属**：记录里已带 bookId，按记录上的 bookId 更新库存。

### A3 变异计划（反向验证）

- 变异点 1：`src/domain/library.ts` 的 `returnBorrow` 里 `available_copies = available_copies + 1` 改成 `+ 0`。
  - 预期：AC-4.1 变红（可借数仍为 1）；改回后变绿。
- 变异点 2：`src/domain/library.ts` 的 `returnBorrow` 里 `if (record.status !== 'borrowed')` 改成 `if (record.status === 'pending')`（放行已归还记录）。
  - 预期：AC-4.2 变红（返回 200 而不是 409）；改回后变绿。
- 变异点 3：`src/domain/library.ts` 的 `renewBorrow` 里 `addDays(record.dueDate, this.config.renewDays)` 改成 `renewDays - 1`。
  - 预期：AC-4.3 变红（2027-01-29 而不是 2027-01-30）；改回后变绿。
- 变异点 4：`src/domain/library.ts` 的 `renewBorrow` 里 `if (record.renewCount >= this.config.maxRenewals)` 改成 `>`。
  - 预期：AC-4.4 变红（第二次续借返回 200 而不是 409）；改回后变绿。

## B · 学生审核

### B1 逐条批注

- B-AC-4.1 已核对，无改动（21:48）
#### B-AC-4.2
- **判断**：改
- **我改了什么**：把 Then 写死为「409 + reason=invalid_state + message 含『该记录不是借出中』+ status 仍 returned + 可借数仍为 2」
- **为什么**：只写「再次归还被拒」不能证明没有重复加库存，可借数不变才是重复归还最危险的后果
- B-AC-4.3 已核对，无改动（21:49）
- B-AC-4.4 已核对，无改动（21:49）

### B2 本轮我的判断

- 四条场景与 `docs/grill/group-06-grill-20261228-2105-...md` 的 decisions（AC-4.1~4.4）逐字对照一致，没有新增需求；AC-4.3 的「2027-01-30」经手算与 `addDays('2026-12-31', 30)` 一致（12 月 31 日 + 30 天 = 1 月 30 日）。
- 灰区 1（逾期续借）：同意采用 PRD §11 的临时口径「不能」，本轮实现但不单测，避免在 15 条之外加编号。
- 灰区 2（非本人操作）：同意实现 403 但不新增 AC，权限总口径已由迭代 3 的 AC-3.3 立住。
- 最危险的点是重复归还导致库存多加（可借数变 3），已要求 A3 变异点 2 专门放行 returned 来验证。

### B3 批准

> 判据岗签字：江旭丰　2026-12-28 21:50
> （签字行由 `node tools/approve.mjs 5 --by 江旭丰` 生成，绑定 A 区摘要）

<!-- gate-approval v1 h:4514f89ffc56afb1 t:2026-12-28 21:41 by:江旭丰 -->
