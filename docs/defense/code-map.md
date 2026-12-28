# 代码导览图 · 第 6 组 · 校园图书借阅管理系统

## 一张图看结构

```
请求（x-user-id / x-user-role）
   │
   ▼
src/server.ts        进程入口：读 PORT/HOST/DB_PATH，app.listen
   │
   ▼
src/app.ts           Fastify 路由 + 统一错误处理（AppError/ZodError → {reason,message}）
   │  Zod 校验（schemas.ts）
   ▼
src/domain/library.ts  业务全在这一层：Library 类，事务内读写
   │  ├─ rules.ts       纯函数：addDays / isOverdue / checkBorrowEligibility
   │  ├─ config.ts      常量：借期 30 天、上限 3 本、续借 1 次 +30 天、分页 10/50
   │  ├─ errors.ts      AppError(statusCode, reason, message)
   │  └─ types.ts       Actor / Book / BorrowRecord / BorrowView(overdue)
   ▼
src/infra/db.ts      better-sqlite3：打开数据库、建表 books / borrow_records
```

## 关键文件与行号

| 文件 | 位置 | 内容 |
|---|---|---|
| `src/app.ts` | 17 | `actorOf`：从请求头取身份，缺失/非法 → 401 `unauthorized` |
| `src/app.ts` | 29 | `registerErrorHandler`：领域错误、参数校验、非法 JSON 统一成 `{reason,message}` |
| `src/app.ts` | 64 / 72 | `POST /api/books`、`GET /api/books?isbn=` |
| `src/app.ts` | 78 / 86 | `POST /api/borrows`、`GET /api/borrows`（status/page/pageSize） |
| `src/app.ts` | 95 / 102 | `approve`、`reject`（管理员） |
| `src/app.ts` | 110 / 117 | `return`、`renew`（本人 reader） |
| `src/domain/library.ts` | 84 | `addBook`（AC-1.1/1.2） |
| `src/domain/library.ts` | 106 | `submitBorrow`：库存与上限判断 → pending，可借数 -1（AC-2.1~2.3） |
| `src/domain/library.ts` | 128 | `approveBorrow`：pending→borrowed，dueDate = 今天 + 30（AC-3.1/3.3） |
| `src/domain/library.ts` | 145 | `rejectBorrow`：pending→rejected，reason 必填，可借数 +1（AC-3.2/3.3） |
| `src/domain/library.ts` | 161 | `returnBorrow`：仅本人、borrowed→returned，可借数 +1（AC-4.1/4.2） |
| `src/domain/library.ts` | 177 | `renewBorrow`：本人、borrowed、renewCount<1、未逾期→ dueDate+30（AC-4.3/4.4、回归） |
| `src/domain/library.ts` | 196 | `listBorrows`：reader 仅自己；status 筛选；分页；每条附 overdue（AC-5.1~5.3） |
| `src/domain/rules.ts` | 9 | `addDays`：纯日期字符串加减，跨月跨年 |
| `src/domain/rules.ts` | 16 | `isOverdue`：`status === 'borrowed' && toDateStr(now) > dueDate` |
| `src/domain/rules.ts` | 30 | `checkBorrowEligibility`：库存 > 0、未归还数（pending+borrowed）< 3 |
| `src/domain/schemas.ts` | 3 / 14 / 20 / 26 | 录入图书、发起借阅、驳回、列表查询的 Zod 规则（pageSize 上限 50） |
| `src/infra/db.ts` | 7 | 两表 DDL + 索引；`openDatabase` 自动建目录 |
| `src/server.ts` | 1 | 启动入口：`buildApp` + `listen` + 优雅关闭 |

## 15 条 AC ↔ 测试 ↔ 实现 对照

| AC | 一句话 | 测试（文件:行） | 实现（文件:行） | 变异点（改哪一行能变红） |
|---|---|---|---|---|
| AC-1.1 | 管理员录入图书成功，可借数=馆藏数，按 ISBN 可查 | `tests/iter02.test.ts:42` | `library.ts:84`、`app.ts:64` | `available_copies` 初值改为 0 |
| AC-1.2 | 馆藏数 0 被拒 400 | `tests/iter02.test.ts:59` | `schemas.ts:3`（`positive()`） | `totalCopies` 改 `nonnegative()` |
| AC-2.1 | 借阅有库存图书成功，生成 pending，可借数 -1 | `tests/iter02.test.ts:71` | `library.ts:106` | 借阅时不减 `available_copies` |
| AC-2.2 | 无库存借阅被拒 409 `no_stock` | `tests/iter02.test.ts:89` | `rules.ts:30` | 库存判断 `<= 0` 改 `< 0` |
| AC-2.3 | 未归还达 3 本后再借被拒 409 `borrow_limit` | `tests/iter02.test.ts:106` | `rules.ts:30` | 上限 `>=` 改 `>` |
| AC-3.1 | 审批通过：borrowed，dueDate=审批日+30，approvedBy | `tests/iter03.test.ts:52` | `library.ts:128` | `loanDays` 改 `loanDays - 1` |
| AC-3.2 | 驳回：rejected，保存原因，可借数 +1 | `tests/iter03.test.ts:72` | `library.ts:145` | 驳回时库存 +0 |
| AC-3.3 | 非管理员审批 403，状态不变 | `tests/iter03.test.ts:92` | `app.ts:95`（requireAdmin） | 审批路由放行 reader |
| AC-4.1 | 归还成功：returned，returnedAt，可借数 +1 | `tests/iter05.test.ts:64` | `library.ts:161` | 归还时库存 +0 |
| AC-4.2 | 重复归还被拒 409 `invalid_state` | `tests/iter05.test.ts:80` | `library.ts:161` | 状态判断改成只拦 pending |
| AC-4.3 | 首次续借：+30 天，续借次数 1 | `tests/iter05.test.ts:99` | `library.ts:177` | `renewDays` 改 `renewDays - 1` |
| AC-4.4 | 二次续借被拒 409 `renew_limit` | `tests/iter05.test.ts:115` | `library.ts:177` | 续借上限 `>=` 改 `>` |
| AC-5.1 | 空借阅列表 200，`items=[]`、`total=0`、`page=1`、`pageSize=10` | `tests/iter06.test.ts:49` | `library.ts:196`、`schemas.ts:26` | `total` 改 `total + 1` |
| AC-5.2 | `status=borrowed` 只返回借出中记录，`total` 一致 | `tests/iter06.test.ts:60` | `library.ts:196` | `status = ?` 改 `status != ?` |
| AC-5.3 | 到期日当天 `overdue=false`，次日 `overdue=true` | `tests/iter06.test.ts:79` | `rules.ts:16` | `>` 改 `>=` |

**非 AC 回归（不计入 15 条分母）**：`tests/iter06.test.ts:96` 重启进程后数据仍在；`tests/iter06.test.ts:110` 逾期续借 409 `overdue`。
**单元测试**：`tests/unit/rules.test.ts` 5 条（`addDays` 跨月/跨年、`isOverdue`、`toDateStr`），不 import 业务之外的东西。

## 答辩被指认时的答法（30 秒版）

1. **「AC-5.2 在哪测？实现在哪？」** → `tests/iter06.test.ts:60`，实现 `src/domain/library.ts:196` 的 `where.push('status = ?')`；把等号取反测试立刻红。
2. **「逾期判断在哪？」** → `src/domain/rules.ts:16`，`toDateStr(now) > dueDate`，纯函数，单测在 `tests/unit/rules.test.ts`。
3. **「为什么验收测试不 import src？」** → 课程要求黑盒：`tests/iter*.test.ts` 只通过 `buildApp({ dbPath: ':memory:', now })` + `app.inject` 发 HTTP 请求，不直接调 `Library`，实现重构不影响验收测试。
4. **「数据库表结构？」** → `src/infra/db.ts:7`：`books(id,title,isbn,total_copies,available_copies,created_at)`；`borrow_records(id,book_id,reader_id,status,created_at,approved_by,approved_at,due_date,returned_at,reject_reason,renew_count)`。