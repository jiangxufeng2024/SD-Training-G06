# 互验记录 · 第 3 轮

## 第 3 轮（2026-12-28）

**验收组**：待跨组互验（第 ___ 组）　　**被验组**：第 6 组　　**验收员**：江旭丰（组内交叉预验，跨组验收员待课堂补签）

---

## 1. 逐条判定（对着被验组的 `acceptance-record.md`，我实际跑过）

| 验收标准 | 我判 | 我依据什么（跑了什么命令 / 看了哪行） |
|---|---|---|
| AC-3.1 | ☑通过 □不通过 | `pnpm exec vitest run tests/iter03.test.ts -t "AC-3.1"` 通过；读 `tests/iter03.test.ts:52-70`：固定时钟 2026-12-01，断言 200、borrowed、admin-m、dueDate=2026-12-31 |
| AC-3.2 | ☑通过 □不通过 | 跑 `-t "AC-3.2"` 通过；读 `tests/iter03.test.ts:72-90`：断言 rejected、rejectReason、approvedBy，且 GET /api/books 可借数 0→1；变异 2（+1→+0）变红 |
| AC-3.3 | ☑通过 □不通过 | 跑 `-t "AC-3.3"` 通过；读 `tests/iter03.test.ts:92-103`：断言 403、forbidden、message 含「无权限」、记录仍 pending；变异 3（放行 reader）变红 |

## 2. 对抗条目（必填至少 1 条）

| 争议点 | 我为什么不通过 | 对方为什么坚持 | 最后怎么收场 |
|---|---|---|---|
| AC-3.1 的 Then 是否漏了「审批时间 approvedAt」 | 我第一遍判不通过：记录把 `approvedBy` 写进去了，但没断言 `approvedAt`，没法证明「审批当日」被记录 | 对方（袁慧恩）坚持 PRD 的 Then 原文只要求「审批人为 M；应还日期为审批当日往后 30 天」，没要求审批时间字段 | 对照 PRD §6.3 AC-3.1 与 decisions 原文，Then 确实不含 approvedAt；改判通过，把「approvedAt 是否需要可观测」记入 `docs/iter-03/retro.md` 下轮候选，不在这轮硬加断言 |

## 3. 一句话建议

> 给被验组：`tests/iter03.test.ts:93` 的 `approve(recordId, readerA)` 只测了「读者批通过」，建议下一轮把「非管理员驳回」（读者调用 `POST /api/borrows/:id/reject` 应 403）也补进权限测试，避免只守了一个入口（已记入 retro 下轮候选）。

---

## 教师怎么用

- 对抗条目有具体行号与对照原文；跨组验收员签字后本表生效。