# 验收记录 · 第 6 轮

## 第 6 轮（2026-12-29）

| 验收标准 | 判定条件（抄闸门 A1 一句话） | 负责人 | 证据（测试文件 / 命令输出 / 提交） | 判定 | 验收员 |
|---|---|---|---|---|---|
| AC-2.4 | A 已有 2 场有效报名（1 confirmed + 1 waitlisted）再报第 3 场返回 409、reason=registration_limit、message 含「最多同时报 2 场」，第 3 场计数 0，A 仍 2 条记录；取消候补那场后再报第 3 场返回 201 confirmed | 袁慧恩 | `tests/iter06.test.ts:91`；`docs/iter-06/evidence.md` 红 10:00 / 绿 10:00 / 变异 10:01 | 通过 | 江旭丰（组内预验，待跨组复核） |
| AC-3.1 | A 取消返回 200、status=cancelled、waitlistSeq=null；B 变 confirmed 且 waitlistSeq=null，C 变 waitlisted 序号 1；名单 31 条不含 A，confirmed 30 条 | 江旭丰 | `tests/iter06.test.ts:129`；`evidence.md` 红 10:00 / 绿 10:00 / 变异 10:01（2 次） | 通过 | 袁慧恩（组内预验，待跨组复核） |
| AC-4.3 | A 查自己的记录返回 200、2 条且全部 memberId=member-a，活动一 confirmed/null、活动二 waitlisted/1，响应不含 member-b | 江旭丰 | `tests/iter06.test.ts:165`；`evidence.md` 红 10:00 / 绿 10:00 / 变异 10:01 | 通过 | 袁慧恩（组内预验，待跨组复核） |

> 判定只填 **通过 / 未通过**。跨组验收员签字在课堂互验时补签（本表先由组内交叉预验）。

---

## 未通过 / 阻断项

| 验收标准 | 为什么未通过 | 属阻断吗 | 处置（修 / 记入 retro 下轮候选） |
|---|---|---|---|
| （无） | | | |

---

## 本轮覆盖自检

- [x] 闸门 A 区每条 AC 都出现在本表（AC-2.4、AC-3.1、AC-4.3 共 3 条，一条不漏）
- [x] 每条的证据指向真实文件 / 命令输出，不是「口头说通过」
- [x] `node tools/ac-coverage.mjs --iter 6` 全绿（3 条 AC 全 ✓，本轮 4 次变异记录）
- [x] 负责人列两人都有（袁慧恩 1 条、江旭丰 2 条；判据岗/集成岗轮换见整体计划 §4）

---

## 教师怎么用

- 只看这张表 + 闸门 A 区；本表每条都写了 `tests/iter06.test.ts` 行号与 `evidence.md` 的时间戳。
- 未通过 / 阻断项：无。全量回归：`pnpm verify` → 19 passed（15 条 AC + 4 条单元规则）。
