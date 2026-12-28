# agent-notes · 江旭丰（2024010940423）

## 第 2 轮（2026-12-28）

1. **我让 agent 做了什么**：按 US-1 / US-2 起草迭代 2 押门 A 区的 5 条场景，并为 AC-1.2、AC-2.3 写验收断言。
2. **它错在哪**：第一版只把「请求被拒」写成 400/409，没写 `message` 要含什么；AC-2.3 的 Given 只写「另一本书」，没写清是书四（可借数 1），分不清被上限拦还是同书拦。
3. **我怎么发现的**：对照 `docs/grill/group-06-grill-20261228-2105-...md` 的 decisions 逐条读，发现 AC-1.2 的 Then 少了「馆藏数必须为正整数」文案、AC-2.3 的 When 对象不明确，于是在 B 区判「改」并把口径写进 A 区，再跑 `node tools/approve.mjs 2 --by 江旭丰` 签字（时间 2026-12-28T21:32）。

## 第 3 轮（2026-12-28）

1. **我让 agent 做了什么**：按 AC-3.1 / AC-3.2 实现 `approveBorrow` 与 `rejectBorrow`，并在两条路由上做管理员角色校验。
2. **它错在哪**：把数据库列名 `book_id` 直接当成领域对象字段用（`record.book_id`），`tsc --noEmit` 报 TS2551：`Property 'book_id' does not exist on type 'BorrowRecord'`。
3. **我怎么发现的**：实现后先跑 `pnpm exec tsc --noEmit`，看到 `src/domain/library.ts(154,107)` 报错，按提示改成 `record.bookId` 后 `pnpm verify` 13 个测试全绿（时间 2026-12-28T21:38）。

## 第 5 轮（2026-12-28）

1. **我让 agent 做了什么**：起草迭代 5 闸门 A 区的 4 条场景（AC-4.1~4.4），并按 decisions 核对 AC-4.2 的「可借数仍为 2」。
2. **它错在哪**：AC-4.3 第一版把「2026-12-31 续借后延后 30 天」手算成 2027-01-31，和 decisions 原文的 2027-01-30 不一致；AC-4.4 的 Given 也没写清首次续借是在 2026-12-15 完成的。
3. **我怎么发现的**：用 `node -e "console.log(new Date(Date.UTC(2026,11,31)+30*86400000).toISOString().slice(0,10))"` 复算得到 2027-01-30，回到 B 区把 AC-4.3 的 Then 改回 2027-01-30，并让测试同时断言续借前 2026-12-31 与续借后 2027-01-30，随后跑 `node tools/approve.mjs 5 --by 江旭丰` 签字（时间 2026-12-28T21:50）。

## 第 6 轮 · 江旭丰

1. **我让 agent 做了什么**：按 AC-5.1~5.3 实现 `listBorrows` 的 status 筛选、分页元信息与 overdue 标记，并跑全量回归与三次变异。
2. **它错在哪**：AC-5.1 的测试第一版只断言 `items` 长度为 0，没断言 `total/page/pageSize`——旧接口返回 `{ items: [] }` 也能过，等于没验到分页元信息。
3. **我怎么发现的**：跑 `pnpm exec vitest run tests/iter06.test.ts` 时发现 AC-5.1 在实现前就绿了（红证据缺失），回到 `tests/iter06.test.ts:52-55` 补上 total=0、page=1、pageSize=10 三条断言，再跑立刻变红（`expected undefined to be 0`），实现后才转绿（时间 2026-12-28T21:44）。
