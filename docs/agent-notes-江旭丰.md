# agent-notes · 江旭丰（2024010940423）

> 与仓库根目录 `agent-notes.md` 同步的本文件，只保留江旭丰本人的记录。

## 第 2 轮 · 江旭丰

1. **我让 agent 做了什么**：按 US-1 / US-2 起草迭代 2 闸门 A 区的 4 条场景（AC-1.1、AC-1.2、AC-2.1、AC-2.3），并为本轮写 `tests/iter02.test.ts` 与 `tests/unit/rules.test.ts`。
2. **它错在哪**：第一版 AC-2.3 的 Given 只写「报名已截止」，没有把「截止时刻整点差一秒」写进 When；另外 `deadline` 一开始按普通字符串收，没要求带时区，跨时区比较会错位。
3. **我怎么发现的**：对照 PRD §6 的 AC-2.3 Then 逐字读，发现「已截止」两侧（17:59:59 / 18:00:00）没有都断言，于是 B 区判「改」把三次时钟拨动写进 A1；时区问题是在写 `schemas.ts` 时用 `node -e "Date.parse('2026-12-31 18:00')"` 复算发现按本机时区解析，改成 `.datetime({ offset: true })` 后重签 `node tools/approve.mjs 2 --by 江旭丰`（时间 2026-12-29T09:50）。
