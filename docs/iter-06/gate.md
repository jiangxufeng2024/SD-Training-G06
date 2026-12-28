# 迭代 6 · 判据闸门（半天 6 / 第 4 个开发轮）

## A · AI 起草

### A0 本轮加什么

- 本轮故事：US-5《查询借阅记录与逾期判断》
- 本轮场景：AC-5.1、AC-5.2、AC-5.3（共 3 条）
- 一句话：把 `GET /api/borrows` 升级成带「状态筛选 + 分页元信息（total/page/pageSize）+ 每条记录的 overdue 标记」的查询口，并立住「0 条空列表」「到期日当天不算逾期、次日才算」两条边界。
- 本轮顺带做两件 PRD §7 的非功能回归（不占 AC 编号）：重启进程后数据仍在（重新打开同一 SQLite 文件）、逾期记录续借被拒（409 overdue，迭代 5 的灰区口径）。
- 本轮不碰：新增业务写操作（录入/借阅/审批/归还/续借都已在前面轮次完成）；不做导出、不做图书删除。

### A1 场景明细

#### AC-5.1　新读者查看借阅列表返回空列表

- **类型**：边界
- **级别**：L2
- **Given**：读者 A 已登录（`x-user-id: reader-a`、`x-user-role: reader`）；A 名下没有任何借阅记录
- **When**：A 调用 `GET /api/borrows?page=1&pageSize=10`
- **Then**：返回 200；`items = []`（长度 0）；`total = 0`、`page = 1`、`pageSize = 10`（空列表也带完整分页元信息，不报错）
- **测试**：tests/iter06.test.ts:49

#### AC-5.2　按状态筛选借阅记录

- **类型**：正常
- **级别**：L2
- **Given**：馆藏 3 册的《软件工程导论》；读者 A 有 1 条 pending 记录、读者 B 有 1 条已审批通过的 borrowed 记录、读者 C 有 1 条已审批并已归还的 returned 记录；管理员 M 已登录
- **When**：M 调用 `GET /api/borrows?status=borrowed`
- **Then**：返回 200；`items` 长度 1 且 `total = 1`；`items` 中每条记录的 `status` 都是 borrowed
- **测试**：tests/iter06.test.ts:60

#### AC-5.3　到期日当天不算逾期、次日算逾期

- **类型**：边界
- **级别**：L3
- **Given**：固定时钟 2026-12-01T10:00:00Z；馆藏 1 册的《软件工程导论》已被读者 A 借阅并审批通过（记录 #1 为 borrowed，dueDate=2026-12-31）
- **When**：把时钟拨到 2026-12-31T10:00:00Z，A 调用 `GET /api/borrows`；再把时钟拨到 2027-01-01T01:00:00Z，A 再调用 `GET /api/borrows`
- **Then**：第一次返回的 `items[0].overdue = false`；第二次返回同一条记录的 `overdue = true`
- **测试**：tests/iter06.test.ts:79

**本轮不变式**：`GET /api/borrows` 的返回结构统一为 `{ items, total, page, pageSize }`，兼容前几轮测试只读 `items` 的写法；`overdue` 只由「status=borrowed 且今天 > dueDate」决定，不写库、只读时计算；读者身份查询始终只返回自己的记录，status 筛选只在其可见范围内生效。

### A2 本轮不做什么

- 不新增借阅/审批/归还/续借写操作
- 不做借阅历史导出、报表、罚款计算
- 不做管理员删除图书
- 不做按书名/读者姓名的模糊搜索（PRD 未立项）

### A2b 灰区

- **pageSize 超过 50**：返回 400 `validation_error`（message 含「pageSize 不能超过 50」）；不新增 AC，靠 zod schema 约束。
- **status 传入非法值**（如 `?status=foo`）：返回 400 `validation_error`；不新增 AC。
- **默认分页**：不传 page/pageSize 时按 page=1、pageSize=10 处理，保持迭代 2 起的调用方不受影响。
- **逾期记录续借**：沿用迭代 5 灰区口径（409 overdue）；本轮加一条非 AC 的回归测试，不加编号。

### A3 变异计划（反向验证）

- 变异点 1：`src/domain/library.ts` 的 `listBorrows` 里 `return { items, total, page, pageSize }` 中 `total` 改成 `total + 1`。
  - 预期：AC-5.1 变红（空列表 total 变成 1）；改回后变绿。
- 变异点 2：`src/domain/library.ts` 的 `listBorrows` 里 `where.push('status = ?')` 改成 `where.push('status != ?')`。
  - 预期：AC-5.2 变红（返回 2 条而非 1 条）；改回后变绿。
- 变异点 3：`src/domain/rules.ts` 的 `isOverdue` 里 `toDateStr(now) > dueDate` 改成 `>=`。
  - 预期：AC-5.3 变红（到期日当天 overdue=true）；改回后变绿。

## B · 学生审核

### B1 逐条批注

- B-AC-5.1 已核对，无改动（21:56）
#### B-AC-5.2
- **判断**：改
- **我改了什么**：把 Then 补成「items 长度 1 且 total = 1，items 中每条 status 都是 borrowed」
- **为什么**：只断言长度 1 不能证明筛出来的就是借出中，必须同时断言每条记录的状态都是 borrowed
- B-AC-5.3 已核对，无改动（21:56）

### B2 本轮我的判断

- 三条场景与 `docs/grill/group-06-grill-20261228-2105-...md` 的 decisions（AC-5.1~5.3）一致，无新增需求。
- 灰区（pageSize 上限、非法 status、默认分页）：同意 AI 的 schema 约束做法，不额外加 AC。
- 我认为本轮顺带的 2 条非功能回归（重启后数据仍在、逾期续借被拒）是迭代 5 retro 的「下轮候选」落地，同意不占 AC 编号。
- 最危险的是逾期边界把到期日当天算成逾期（`>` 写成 `>=`），已要求 A3 变异点 3 专门打它。

### B3 批准

> 判据岗签字：袁慧恩　2026-12-28 21:57
> （签字行由 `node tools/approve.mjs 6 --by 袁慧恩` 生成，绑定 A 区摘要）

<!-- gate-approval v1 h:3b1887c8079b3411 t:2026-12-28 21:44 by:袁慧恩 -->
