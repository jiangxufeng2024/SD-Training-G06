# 互验记录 · 第 3 轮

## 第 3 轮（2026-12-29）

**验收组**：待跨组互验（第 ___ 组）　　**被验组**：第 6 组　　**验收员**：江旭丰（组内交叉预验，跨组验收员待课堂补签）

> 说明：本轮判据岗为袁慧恩，由江旭丰按验收员口径逐条跑一遍；课堂跨组互验时请另一组填写组号并签字，不代签。

---

## 1. 逐条判定（对着被验组的 `acceptance-record.md`，我实际跑过）

| 验收标准 | 我判 | 我依据什么（跑了什么命令 / 看了哪行） |
|---|---|---|
| AC-1.3 | ☑通过 □不通过 | 跑 `pnpm exec vitest run tests/iter03.test.ts -t "AC-1.3"` 通过；读 `tests/iter03.test.ts:83-105`，发布与关闭都断言 403/forbidden/「无权限」，列表 1 条且 status=open |
| AC-1.4 | ☑通过 □不通过 | 跑 `-t "AC-1.4"` 通过；读 `tests/iter03.test.ts:107-128`，关闭 200→closed，列表回读 closed，报名 409/registration_closed/「已关闭」且计数 0 |
| AC-2.5 | ☑通过 □不通过 | 跑 `-t "AC-2.5"` 通过；读 `tests/iter03.test.ts:130-146`，201/waitlisted/seq=1/member-b，confirmedCount 30、waitlistCount 1；变异 2 改坏后变红（`expected 'confirmed' to be 'waitlisted'`） |
| AC-2.6 | ☑通过 □不通过 | 跑 `-t "AC-2.6"` 通过；读 `tests/iter03.test.ts:148-174`，C 拿 2 号、计数 30/2，并从 `GET /api/activities/1/registrations` 回读 B 仍为 1 号；变异 1 改坏后变红（`expected 1 to be 2`） |
| AC-4.1 | ☑通过 □不通过 | 跑 `-t "AC-4.1"` 通过；读 `tests/iter03.test.ts:176-200`，32 条、30 confirmed 且 seq=null、2 条 waitlisted 等于 `[['member-b',1],['member-c',2]]`、无其它状态 |
| AC-4.2 | ☑通过 □不通过 | 跑 `-t "AC-4.2"` 通过；读 `tests/iter03.test.ts:202-218`，403/forbidden/「无权限」、`body.items` 为 undefined、响应 JSON 不含 `member-b`；变异 3 改坏后变红（`expected 200 to be 403`） |

## 2. 对抗条目（**必填至少 1 条**）

| 争议点 | 我为什么不通过 | 对方为什么坚持 | 最后怎么收场 |
|---|---|---|---|
| AC-2.5 变异 2 之后已报名数会变成 31（超容量），算不算「测试真正守住容量」 | 我判不通过：AC-2.5 的断言只查了 `status`，超容量这件事是 SQLite 的 `CHECK`/计数逻辑之外的漏洞，担心容量上限没有测试守 | 袁慧恩坚持：AC-2.5 的 Then 只要求「状态候补中、序号 1、已报名仍 30」，超容量断言属于 AC-2.7（并发抢最后 1 个名额）的 Then「已报名人数为 30 且不超过容量」，迭代 4 会显式断言 | 对照 `docs/需求文档.md` AC-2.7 Then 与 `docs/整体迭代计划.md` 迭代 3 行，确认容量不超员的断言排在 AC-2.7；本轮改判通过，并把「AC-2.7 要断言 confirmedCount ≤ capacity 与总记录 2 条」写进迭代 4 闸门准备清单 |

## 3. 一句话建议

> 给被验组：AC-4.2 的 `not.toContain('member-b')` 只覆盖了一个他人 id，建议迭代 4 把 `seed-1` 也纳入不泄露断言（已在 `tests/iter03.test.ts:214` 有 `items` 为 undefined 的兜底）；已记入 `docs/iter-03/retro.md` 下轮候选。

---

## 教师怎么用

- 对抗条目具体到行号、命令与失败输出；跨组验收员签字后本表生效。
- 被验组 `acceptance-record.md` 6 条判定与本表一致（6 条通过）。
