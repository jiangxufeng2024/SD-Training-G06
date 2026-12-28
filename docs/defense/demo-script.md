# 3 分钟演示脚本 · 第 6 组 · 校园图书借阅管理系统

**演示人**：江旭丰（前半：录入/借阅/审批）→ 袁慧恩（后半：续借/归还/查询筛选/逾期）
**原则**：只演 15 条验收标准里的内容，不演计划外功能；每步先说 AC 编号，再敲命令，再念响应。

## 0. 准备（演示前 10 秒）

```powershell
cd D:\SD-Training-G06
$env:PORT = 3000; $env:DB_PATH = "$env:TEMP\g06-demo.sqlite"
Remove-Item $env:DB_PATH -ErrorAction SilentlyContinue
pnpm start          # 另开一个终端；看到「校园图书借阅管理系统已启动」即可
```

> 演示用 PowerShell 函数（粘贴一次即可）：
> ```powershell
> function demo($m,$p,$u,$r,$b){ $h=@{"x-user-id"=$u;"x-user-role"=$r}; if($b){ $j=$b|ConvertTo-Json -Compress; Invoke-RestMethod -Method $m -Uri "http://127.0.0.1:3000$p" -Headers $h -ContentType "application/json; charset=utf-8" -Body ([Text.Encoding]::UTF8.GetBytes($j)) | ConvertTo-Json -Depth 5 -Compress } else { Invoke-RestMethod -Method $m -Uri "http://127.0.0.1:3000$p" -Headers $h | ConvertTo-Json -Depth 5 -Compress } }
> ```

## 1. 录入图书（AC-1.1 / AC-1.2）— 江旭丰

```powershell
demo POST /api/books m1 admin @{title="数据库系统概论";isbn="9787040406641";totalCopies=1}
# 期望 201，book.availableCopies = 1，createdAt = 2026-12-28
demo POST /api/books m1 admin @{title="零库存";isbn="9780000000001";totalCopies=0}
# 期望 400 {"reason":"validation_error","message":"馆藏数必须为正整数"}
```

## 2. 借阅申请与上限/库存拒绝（AC-2.1~2.3）— 江旭丰

```powershell
demo POST /api/borrows r1 reader @{bookId=1}
# 期望 201，record.status = pending，books[1].availableCopies 由 1 变 0
demo POST /api/borrows r2 reader @{bookId=1}
# 期望 409 {"reason":"no_stock", ...}
```

> 上限 3 本：同书 totalCopies=3 时 r1 连借 3 次成功、第 4 次 409 `borrow_limit`（对应 `tests/iter02.test.ts:106`，可只念测试名不重敲）。

## 3. 审批（AC-3.1~3.3）— 江旭丰

```powershell
demo POST /api/borrows/1/approve r1 reader @{}
# 期望 403 {"reason":"forbidden","message":"无权限：只有管理员可以审批"}
demo POST /api/borrows/1/approve m1 admin @{}
# 期望 200，status = borrowed，dueDate = 2027-01-27（审批日 2026-12-28 + 30 天）
```

> 驳回（AC-3.2）：可在另一条 pending 记录上 `POST /api/borrows/2/reject`，body `{"reason":"馆藏已借出"}`，期望 200、`rejectReason` 有值、可借数 +1。（现场时间够就演，不够就指测试 `tests/iter03.test.ts:72`。）

## 4. 续借与归还（AC-4.1~4.4）— 袁慧恩

```powershell
demo POST /api/borrows/1/renew r1 reader @{}
# 期望 200，dueDate 2027-01-27 → 2027-02-26，renewCount = 1
demo POST /api/borrows/1/renew r1 reader @{}
# 期望 409 {"reason":"renew_limit","message":"每本只能续借 1 次"}
demo POST /api/borrows/1/return r1 reader @{}
# 期望 200，status = returned，returnedAt 有值，books[1].availableCopies 回到 1
demo POST /api/borrows/1/return r1 reader @{}
# 期望 409 {"reason":"invalid_state","message":"该记录不是借出中"}
```

## 5. 查询筛选与分页（AC-5.1 / 5.2）— 袁慧恩

```powershell
demo GET "/api/borrows?status=borrowed&page=1&pageSize=10" r1 reader $null
# 期望 200，items = []、total = 0、page = 1、pageSize = 10（借出的那条已归还，所以空列表带分页元信息）
demo GET "/api/borrows?status=returned" r1 reader $null
# 期望 200，items 只有 id=1 一条，status = returned，total = 1，每条带 overdue = false
```

## 6. 逾期边界（AC-5.3）— 袁慧恩

真实服务器时钟是「今天」，没法现场拨表，所以这一步跑注入时钟的验收测试，并现场讲口径：

```powershell
pnpm exec vitest run tests/iter06.test.ts -t "AC-5.3"
# 期望 1 passed：固定时钟 2026-12-31（到期日当天）overdue=false；2027-01-01（次日）overdue=true
```

- 口径：`overdue = 状态为 borrowed 且 today > dueDate`（`src/domain/rules.ts:16`），到期日当天不算逾期。
- 顺带说明：逾期记录续借返回 409 `overdue`（`tests/iter06.test.ts:110`）。

## 7. 收尾（10 秒）

```powershell
pnpm verify    # 22 passed（5 个测试文件），tsc --noEmit 无错误
```

> 一句总结：四轮 15 条 AC 全部先红后绿、每条都做过一次「改坏→红→还原→绿」变异验证；过程记录在 `docs/iter-02/03/05/06`，轨迹在 `docs/trace/`。

## 答辩分工与时间

| 时间 | 内容 | 谁 | AC |
|---|---|---|---|
| 0:00–0:20 | 开场：选题一句话 + 技术栈（Fastify + SQLite + Vitest） | 江旭丰 | — |
| 0:20–1:20 | 录入 → 借阅 → 审批（含越权） | 江旭丰 | AC-1.x、2.x、3.x |
| 1:20–2:20 | 续借 → 归还 → 筛选分页 | 袁慧恩 | AC-4.x、5.1、5.2 |
| 2:20–2:50 | 逾期边界测试 + 变异验证说明 | 袁慧恩 | AC-5.3 |
| 2:50–3:00 | `pnpm verify` 22 passed 收尾 | 江旭丰 | — |

## 可能被问到（备答）

1. **为什么 on dueDate 当天不算逾期？** 借期按自然日算，到期日 23:59 前归还都算按时；次日 00:00 起逾期（AC-5.3 的 Then 原文）。
2. **borrow_limit 的 3 本怎么算？** `pending + borrowed` 都占额度，`rejected/returned` 不占（`src/domain/rules.ts:30`）。
3. **并发借走最后一本怎么办？** 本轮未做并发控制，SQLite 单写事务 + 同步 API 顺序执行；列为下轮候选（`docs/iter-06/retro.md` 已记）。
4. **谁写的？** 判据岗与集成岗逐轮轮换：iter-02 江判据/袁集成，iter-03 袁判据/江集成，iter-05 江/袁，iter-06 袁/江；每轮三行自述在 `docs/agent-notes-*.md`。