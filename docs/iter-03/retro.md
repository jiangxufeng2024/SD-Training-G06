# retro.md · 第 3 轮复盘

## 第 3 轮（2026-12-29）

- **卡在哪 / 怎么解**：AC-4.2 要求「不泄露他人信息」，但 403 响应体里只要带 `{reason, message}` 就不会泄露——难在**让「不泄露」变成可判的断言**。解法：对 403 响应同时断言 `body.items === undefined` 且 `JSON.stringify(body)` 不含 `member-b`，把「不泄露」落成字符串级检查。（证据：`tests/iter03.test.ts:214`、`src/app.ts:91` 的角色守卫、trace `2026-12-29T09:57`）
- **代价**：本轮不做重复报名（AC-2.2）与并发（AC-2.7），同一同学重复提交会撞 `UNIQUE(activity_id, member_id)` 返回 500 而不是 409。代价是这轮同学误点两次会看到「服务器内部错误」；换来把候补队列与越权守卫先立住（迭代 4 补 409）。
- **下轮候选**：重复报名返回 409 `already_registered` + 并发抢最后 1 个名额（AC-2.2、AC-2.7）——已抄进 `docs/整体迭代计划.md` 迭代 3（半天 5）行；另把「AC-4.2 不泄露断言补 seed-1」与「AC-2.7 必须断言 confirmedCount ≤ capacity」记入下轮待办。
