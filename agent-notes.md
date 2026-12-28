# agent-notes · 第 6 组（每人一份，按轮追加）

> 组员：江旭丰（2024010940423）、袁慧恩（20240109410）。每位成员的完整记录另见 `docs/agent-notes-江旭丰.md` 与 `docs/agent-notes-袁慧恩.md`（两文件内容与本文件同步，便于 defense-prep 统计）。

## 第 2 轮 · 江旭丰

1. **我让 agent 做了什么**：按 US-1 / US-2 起草迭代 2 押门 A 区的 5 条场景，并为 AC-1.2、AC-2.3 写验收断言。
2. **它错在哪**：第一版只把「请求被拒」写成 400/409，没写 `message` 要含什么；AC-2.3 的 Given 只写「另一本书」，没写清是书四（可借数 1），分不清被上限拦还是同书拦。
3. **我怎么发现的**：对照 `docs/grill/group-06-grill-20261228-2105-...md` 的 decisions 逐条读，发现 AC-1.2 的 Then 少了「馆藏数必须为正整数」文案、AC-2.3 的 When 对象不明确，于是在 B 区判「改」并把口径写进 A 区，再跑 `node tools/approve.mjs 2 --by 江旭丰` 签字（时间 2026-12-28T21:32）。

## 第 2 轮 · 袁慧恩

1. **我让 agent 做了什么**：跑 `node tools/spot-check.mjs --iter 2` 生成抽验单，并核对 evidence.md 的红/绿/变异记录。
2. **它错在哪**：第一次生成抽验单时 evidence.md 还没写，抽验单里「红证据/绿证据=缺、本轮有变异记录=否」，前置核验全是 ✗；另外它只打算在 evidence.md 写「测试通过」，没贴变异失败原文。
3. **我怎么发现的**：读抽验单 `docs/iter-02/spot-check-...md` 第 15 行「✗ 先补证据」和「⚠ 本轮还没有变异记录」，于是先补 `evidence.md` 的 `<!-- ev ... -->` 标记与两次手工变异（AC-2.2 变异 `<=`→`<`、AC-2.3 变异 `>=`→`>`，均变红后还原），再重新生成抽验单变成「✓ 可以抽验」（时间 2026-12-28T21:35）。
## 第 3 轮 · 江旭丰

1. **我让 agent 做了什么**：按 AC-3.1 / AC-3.2 实现 `approveBorrow` 与 `rejectBorrow`，并在两条路由上做管理员角色校验。
2. **它错在哪**：把数据库列名 `book_id` 直接当成领域对象字段用（`record.book_id`），`tsc --noEmit` 报 TS2551：`Property 'book_id' does not exist on type 'BorrowRecord'`。
3. **我怎么发现的**：实现后先跑 `pnpm exec tsc --noEmit`，看到 `src/domain/library.ts(154,107)` 报错，按提示改成 `record.bookId` 后 `pnpm verify` 13 个测试全绿（时间 2026-12-28T21:38）。

## 第 3 轮 · 袁慧恩

1. **我让 agent 做了什么**：起草迭代 3 闸门 A 区 3 条场景，并核对 AC-3.1/3.2 的 Given 与 decisions 原文一致。
2. **它错在哪**：AC-3.3 第一版只写「审批被拒、提示无权限」，没给 403 与 reason=forbidden；AC-3.2 的驳回原因一开始写成可选，与 When 里的「并填写原因」不一致。
3. **我怎么发现的**：对照 PRD 权限矩阵与 decisions 的 AC-3.2/3.3 逐条读，发现无法区分 401（未登录）与 403（越权），于是在 B 区判 AC-3.3「改」，写明 403 + forbidden + message 含「无权限」+ 记录仍 pending，并让 `rejectBorrowSchema` 的 reason 必填，然后跑 `node tools/approve.mjs 3 --by 袁慧恩` 签字（时间 2026-12-28T21:42）。

## 第 5 轮 · 江旭丰

1. **我让 agent 做了什么**：起草迭代 5 闸门 A 区的 4 条场景（AC-4.1~4.4），并按 decisions 核对 AC-4.2 的「可借数仍为 2」。
2. **它错在哪**：AC-4.3 第一版把「2026-12-31 续借后延后 30 天」手算成 2027-01-31，和 decisions 原文的 2027-01-30 不一致；AC-4.4 的 Given 也没写清首次续借是在 2026-12-15 完成的。
3. **我怎么发现的**：用 `node -e "console.log(new Date(Date.UTC(2026,11,31)+30*86400000).toISOString().slice(0,10))"` 复算得到 2027-01-30，回到 B 区把 AC-4.3 的 Then 改回 2027-01-30，并让测试同时断言续借前 2026-12-31 与续借后 2027-01-30，随后跑 `node tools/approve.mjs 5 --by 江旭丰` 签字（时间 2026-12-28T21:50）。

## 第 5 轮 · 袁慧恩

1. **我让 agent 做了什么**：实现 `returnBorrow` 与 `renewBorrow` 并跑全量回归、生成抽验单。
2. **它错在哪**：evidence.md 第一版只在正文写了 4 次变异，却只给 AC-4.1 打了 `<!-- ev AC-4.1 mutation ... -->` 标记，AC-4.2~4.4 缺 mutation 标记。
3. **我怎么发现的**：抽验单抽到 AC-4.2，我回查 `docs/iter-05/evidence.md` §3 发现 AC-4.2 的变异段落下没有标记，于是补齐 4 条 mutation 标记并重跑 `node tools/ac-coverage.mjs --iter 5`，确认「4 条 AC 全过」（时间 2026-12-28T21:43）。
