# 迭代 2 · 判据闸门（半天 2 / 第 1 个开发轮）

## A · AI 起草

### A0 本轮加什么

- 本轮故事：US-1《管理员录入图书》、US-2《读者提交借阅申请》
- 本轮场景：AC-1.1、AC-1.2、AC-2.1、AC-2.2、AC-2.3（共 5 条）
- 一句话：把「管理员录入一本有库存的书 → 读者提交借阅申请 → 可借数 -1、生成待审批记录」这条垂直切片打通；同时把「馆藏数 0」「无库存」「在借达上限 3 本」三条拒绝路径立住。
- 本轮不碰：审批（迭代 3）、归还/续借（迭代 5）、按状态筛选与逾期标记（迭代 6）。`GET /api/borrows` 本轮只提供「看自己的全部记录」作为 AC-2.2 / AC-2.3 的观察口，不加筛选、分页与 overdue 字段。

### A1 场景明细

#### AC-1.1　录入图书成功

- **类型**：正常
- **级别**：L2
- **Given**：管理员已登录（请求头 `x-user-id: admin-1`、`x-user-role: admin`）；库里没有 ISBN=9787111000001 的图书
- **When**：管理员向 `POST /api/books` 提交 `{ "title": "软件工程导论", "isbn": "9787111000001", "totalCopies": 2 }`
- **Then**：返回 201 且 `book.id > 0`、`book.totalCopies = 2`、`book.availableCopies = 2`；`GET /api/books?isbn=9787111000001` 返回的 `items` 恰有 1 条、`title = 软件工程导论`、`availableCopies = 2`（「可借数为 2」「按 ISBN 能查到该书」）
- **测试**：tests/iter02.test.ts:42

#### AC-1.2　馆藏数为零或负数被拒

- **类型**：边界
- **级别**：L3
- **Given**：管理员已登录；库里没有任何图书
- **When**：管理员向 `POST /api/books` 提交 `{ "title": "空库存书", "isbn": "9787111000002", "totalCopies": 0 }`
- **Then**：返回 400，响应 `message` 含「馆藏数必须为正整数」；随后 `GET /api/books` 返回 `items` 长度为 0（库中图书数仍为 0）
- **测试**：tests/iter02.test.ts:59

#### AC-2.1　借阅有库存的图书成功

- **类型**：正常
- **级别**：L2
- **Given**：读者 A 已登录（`x-user-id: reader-a`、`x-user-role: reader`）；已录入《软件工程导论》（ISBN 9787111000001，馆藏 2，可借 2）；A 当前没有借阅记录
- **When**：A 向 `POST /api/borrows` 提交 `{ "bookId": 1 }`
- **Then**：返回 201；`record.status = pending`（待审批）、`record.readerId = reader-a`、`record.bookId = 1`；`GET /api/borrows`（A 的身份）`items` 长度 1；`GET /api/books?isbn=9787111000001` 的 `availableCopies = 1`（可借数由 2 变 1）
- **测试**：tests/iter02.test.ts:71

#### AC-2.2　无库存时借阅被拒

- **类型**：异常
- **级别**：L3
- **Given**：读者 A 已登录；已录入《仅一本》（馆藏 1）；A 已成功借走 1 本，该书可借数为 0；读者 B 已登录且没有记录
- **When**：B 向 `POST /api/borrows` 提交 `{ "bookId": 1 }`
- **Then**：返回 409，`reason = no_stock`，`message` 含「无可借库存」；B 的 `GET /api/borrows` 返回 `items` 长度 0；`GET /api/books?isbn=9787111000003` 的 `availableCopies` 仍为 0
- **测试**：tests/iter02.test.ts:89

#### AC-2.3　达到同时在借上限后被拒

- **类型**：边界
- **级别**：L3
- **Given**：读者 A 已登录；库里有 4 本各 1 册的图书（书一~书四，可借数均为 1）；A 已成功提交前 3 本的借阅申请（3 条未归还记录，状态均为 pending）
- **When**：A 向 `POST /api/borrows` 提交 `{ "bookId": 4 }`（第 4 条申请）
- **Then**：返回 409，`reason = borrow_limit`，`message` 含「最多同时借 3 本」；A 的 `GET /api/borrows` 的 `items` 长度仍为 3；`GET /api/books?isbn=9787111000014` 的 `availableCopies` 仍为 1
- **测试**：tests/iter02.test.ts:106

**本轮不变式**：任何被拒绝的借阅申请（no_stock / borrow_limit）不得改变任何一行 `books.available_copies` 或 `borrow_records`；`available_copies` 永远在 `[0, total_copies]` 内。

### A2 本轮不做什么

- 不做审批通过/驳回接口（`POST /api/borrows/:id/approve|reject` 返回 404）
- 不做归还、续借（迭代 5）
- 不做按 status 筛选、分页、overdue 字段（迭代 6）
- 不做管理员/读者登录鉴权（本轮只按请求头识别身份；角色不符返回 403 的场景排在迭代 3 的 AC-3.3，本轮不写它的测试）
- 不做同一本书重复申请的限制（见 A2b 灰区）

### A2b 灰区

- **同一读者对同一本书提交两条申请**：AC 未规定，本轮按「允许，但同样受在借上限 3 本约束」实现；如果后续要禁，需新增场景并在迭代 3 前改这里。
- **管理员能不能借书**：PRD 权限矩阵只写了管理员「录入/查看/审批」，本轮约定 `POST /api/borrows` 仅 reader 角色可用，管理员调用返回 403（本轮不写测试，迭代 3 的权限测试补上）。
- **ISBN 是否唯一**：PRD 未要求唯一，本轮不建唯一索引，相同 ISBN 可以录入多条。

### A3 变异计划（反向验证）

- 变异点 1：`src/domain/library.ts` 里 `submitBorrow` 的库存判断 `book.availableCopies <= 0` 改成 `book.availableCopies < 0`（无库存不再被拒）。
  - 预期：AC-2.2 变红（返回 201 而非 409）；改回后 AC-2.2 变绿。
- 变异点 2：`src/domain/library.ts` 的在借上限判断 `activeCount >= limits.maxActiveBorrows` 改成 `activeCount > limits.maxActiveBorrows`（off-by-one）。
  - 预期：AC-2.3 变红（第 4 条被放行）；改回后 AC-2.3 变绿。
- 记录方式：`spot-check --iter 2` 的 `{test}` 占位符指向 `tests/iter02.test.ts`，结果写进 `docs/iter-02/evidence.md` 与 `docs/iter-02/spot-check-*.md`。

## B · 学生审核

### B1 逐条批注

- B-AC-1.1 已核对，无改动（21:30）
#### B-AC-1.2
- **判断**：改
- **我改了什么**：把验收口径写死为「400 + message 含『馆藏数必须为正整数』+ 随后 GET /api/books 的 items 长度为 0」
- **为什么**：只写「请求被拒」分不清是参数校验失败还是路由 404，测试没法定点断言
- B-AC-2.1 已核对，无改动（21:31）
- B-AC-2.2 已核对，无改动（21:31）
#### B-AC-2.3
- **判断**：改
- **我改了什么**：把第 4 条申请限定为对「另一本可借数为 1 的书（书四）」提交，并写明 3 条已有记录都是 pending
- **为什么**：如果第 4 条还借已借过的书，就分不清是被上限拦住还是被同书限制拦住，判据会失真

### B2 本轮我的判断

- 灰区 1（同一本书重复申请）：判据没写，同意 AI 的「允许、但受在借上限 3 本约束」的临时口径——不然还要新增场景，本轮容量不够；已让 AI 记在 A2b，后面要禁再补场景。
- 灰区 2（管理员借书）：同意仅 reader 可调 `POST /api/borrows`。本轮没写越权测试，迭代 3 的 AC-3.3 会把「角色不符返回 403」立住。
- 我认为 A 区 5 条都从 PRD 照抄，没有脑补：AC-1.1/1.2 对应 US-1，AC-2.1/2.2/2.3 对应 US-2，Given/When/Then 与 `docs/grill/group-06-grill-20261228-2105-校园图书借阅管理系统.md` 的 decisions 一致。
- 最危险的点是 AC-2.3 的 off-by-one（3 本上限），已要求 A3 变异点 2 专门打它。

### B3 批准

> 判据岗签字：江旭丰　2026-12-28 21:32
> （签字行由 `node tools/approve.mjs 2 --by 江旭丰` 生成，绑定 A 区摘要）

<!-- gate-approval v1 h:ba812fd27317acd9 t:2026-12-28 21:33 by:江旭丰 -->
