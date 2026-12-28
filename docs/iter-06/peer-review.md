# 互验记录 · 第 6 轮

## 第 6 轮（2026-12-28）

**验收组**：待跨组互验（第 ___ 组）　　**被验组**：第 6 组　　**验收员**：江旭丰（组内交叉预验，跨组验收员待课堂补签）

---

## 1. 逐条判定（对着被验组的 `acceptance-record.md`，我实际跑过）

| 验收标准 | 我判 | 我依据什么（跑了什么命令 / 看了哪行） |
|---|---|---|
| AC-5.1 | ☑通过 □不通过 | `pnpm exec vitest run tests/iter06.test.ts -t "AC-5.1"` 通过；读 `tests/iter06.test.ts:49-57`，断言 200、items 长度 0、total=0、page=1、pageSize=10 |
| AC-5.2 | ☑通过 □不通过 | 跑 `-t "AC-5.2"` 通过；读 `tests/iter06.test.ts:60-76`，造了 pending/borrowed/returned 三条，断言筛选后 items 长度 1、total=1、每条 status=borrowed；变异 2 变红 |
| AC-5.3 | ☑通过 □不通过 | 跑 `-t "AC-5.3"` 通过；读 `tests/iter06.test.ts:79-96`，固定时钟先 2026-12-31 再 2027-01-01，断言 overdue false→true；变异 3 变红 |

## 2. 对抗条目（必填至少 1 条）

| 争议点 | 我为什么不通过 | 对方为什么坚持 | 最后怎么收场 |
|---|---|---|---|
| AC-5.1 把 `total/page/pageSize` 写进 Then 是否超出 PRD 的「返回空列表（0 条），不报错」 | 我第一遍判不通过：PRD Then 只要求空列表 0 条不报错，多断言 total/page 是加戏 | 对方（袁慧恩）坚持 `GET /api/borrows` 本轮升级为分页结构，不把 total/page/pageSize 写进 Then 就无法证明空列表也返回完整元信息，也不能区分「空列表 200」与「接口没实现 404」 | 对照 `docs/iter-06/gate.md` A0「返回结构统一为 {items,total,page,pageSize}」与闸门 A2b 默认分页口径，改判通过，并在 `docs/iter-06/retro.md` 记录「响应结构变更兼容旧测试只读 items」的代价说明 |

## 3. 一句话建议

> 给被验组：`tests/iter06.test.ts:103-119` 的 2 条非 AC 回归（重启后数据仍在、逾期续借被拒）没有 `@ac` 编号，报告里要如实写「不计入 15 条 AC，但作为非功能回归保留」，不要混进验收分母（已记入 `docs/iter-06/retro.md`）。

---

## 教师怎么用

- 对抗条目有具体行号与对照原文；跨组验收员签字后本表生效。