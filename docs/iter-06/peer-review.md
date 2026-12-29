# 互验记录 · 第 6 轮

## 第 6 轮（2026-12-29）

**验收组**：待跨组互验（第 ___ 组）　　**被验组**：第 6 组　　**验收员**：江旭丰（组内交叉预验，跨组验收员待课堂补签）

> 说明：本轮判据岗为袁慧恩，由江旭丰按验收员口径逐条跑一遍；课堂跨组互验时请另一组填写组号并签字，不代签。

---

## 1. 逐条判定（对着被验组的 `acceptance-record.md`，我实际跑过）

| 验收标准 | 我判 | 我依据什么（跑了什么命令 / 看了哪行） |
|---|---|---|
| AC-2.4 | ☑通过 □不通过 | 跑 `pnpm exec vitest run tests/iter06.test.ts -t "AC-2.4"` 通过；读 `tests/iter06.test.ts:91-127`：第 3 场 409/registration_limit/「最多同时报 2 场」、第 3 场计数 0、我的记录仍 2 条；取消候补中的活动二后再报活动三得 201 confirmed；`evidence.md` 变异 1 改坏后变红（`expected 201 to be 409`） |
| AC-3.1 | ☑通过 □不通过 | 跑 `-t "AC-3.1"` 通过；读 `tests/iter06.test.ts:129-163`：A cancelled/null、计数 30/1、名单 31 条不含 A、B confirmed/null、C waitlisted/1、confirmed 30 条；`evidence.md` 变异 2（`expected 29 to be 30`）与变异 3（`expected 2 to be 1`）都变红 |
| AC-4.3 | ☑通过 □不通过 | 跑 `-t "AC-4.3"` 通过；读 `tests/iter06.test.ts:165-196`：2 条且全部 member-a、活动一 confirmed/null、活动二 waitlisted/1、响应不含 member-b；`evidence.md` 变异 4（`expected false to be true`）变红 |

## 2. 对抗条目（**必填至少 1 条**）

| 争议点 | 我为什么不通过 | 对方为什么坚持 | 最后怎么收场 |
|---|---|---|---|
| AC-2.4 的「已有 2 条记录不变」用的是 `/api/me/registrations`（本轮新接口），会不会循环自证 | 我第一遍判「不通过」：用本轮刚实现的「我的记录」去验本轮另一条 AC，接口要是查错也发现不了 | 袁慧恩坚持：AC-2.4 的 Given 写的是「A 已有 2 场有效报名」，验证这 2 条仍在，`/api/me/registrations` 正是 AC-4.3 单独验过的观测口；且第 3 场「不产生记录」另用组织者名单与活动计数交叉验了 | 核对 `evidence.md`：AC-2.4 同时断言了活动三 `confirmedCount=0`/`waitlistCount=0`（走 `GET /api/activities`）与 A 的记录 2 条（走我的记录），两条独立观测口一致；改判通过，并把「我的记录不替代组织者名单」写进 `docs/iter-06/retro.md` 下轮候选 |

## 3. 一句话建议

> 给被验组：`listMyRegistrations` 目前按记录 id 升序返回（含已取消），建议在 `docs/defense/code-map.md` 与报告里写清「我的记录 = 全部状态，限报只算 confirmed+waitlisted」这个口径，否则答辩时容易被问「为什么取消了还显示」；已记入 `docs/iter-06/retro.md`。

---

## 教师怎么用

- 对抗条目具体到行号、命令与失败输出；跨组验收员签字后本表生效。
- 被验组 `acceptance-record.md` 3 条判定与本表一致（3 条通过）。
