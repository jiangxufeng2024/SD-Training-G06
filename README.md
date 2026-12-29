# SD-Training-G06 · 社团活动报名与候补系统

> 大数据与人工智能学院 · 人工智能专业 · 《软件开发项目实训》第 6 组
> 成员：江旭丰（2024010940423）、袁慧恩（20240109410）

一句话：组织者发布活动 → 同学报名（满员进候补）→ 有人取消时候补第 1 名自动递补 → 组织者查看完整名单。

## 当前交付（2026-12-29，4 轮迭代已完成）

| 交付物 | 位置 |
|---|---|
| 选题说明 / 选题盘问记录 | `docs/选题说明.md`、`docs/grill/group-06-topic-20261229-0916-社团活动报名与候补系统.md`、`docs/grill/_sessions.md` |
| PRD（17 条场景，做 15 砍 2） | `docs/需求文档.md` |
| 整体迭代计划（4 轮：半天 2/3/5/6） | `docs/整体迭代计划.md` |
| 代码（TypeScript + Fastify + Zod + SQLite） | `src/`（7 个接口，2 张表：`activities`、`registrations`） |
| 测试（15 条 AC + 4 条单元规则） | `tests/iter02|03|05|06.test.ts`、`tests/unit/rules.test.ts` |
| 四轮过程材料（每轮 gate/evidence/acceptance-record/peer-review/retro/spot-check） | `docs/iter-02|03|05|06/` |
| coding 轨迹（哈希链完整） | `docs/trace/iter-02|03|05|06.jsonl` |
| 个人自述（每人一份，按轮追加） | `agent-notes.md`、`docs/agent-notes-江旭丰.md`、`docs/agent-notes-袁慧恩.md` |
| 答辩三件套 | `docs/defense/demo-script.md`、`docs/defense/code-map.md`、`docs/defense/group-06-packet.md` |
| 实训报告（学习通提交用） | `《软件开发项目实训》实训报告.docx` |
| 交付说明（老师文件解读 + 必做清单） | `docs/交付说明.md` |

## 四轮路线与 AC 分布

| 迭代 | 半天（目录） | 本轮唯一新增 | 覆盖场景 | 提交（红 → 绿） |
|---|---|---|---|---|
| 1 | 2（`iter-02`） | 发布活动 → 报名成功的垂直切片 | AC-1.1、AC-1.2、AC-2.1、AC-2.3 | `4c583fc` → `413a0ea` |
| 2 | 3（`iter-03`） | 满员候补与名单权限闭环 | AC-1.3、AC-1.4、AC-2.5、AC-2.6、AC-4.1、AC-4.2 | `051fe64` → `839bf49` |
| 3 | 5（`iter-05`） | 重复报名幂等与并发抢最后 1 个名额 | AC-2.2、AC-2.7 | `f747251` → `3f66515` |
| 4 | 6（`iter-06`） | 取消自动递补与每人限报 2 场 | AC-2.4、AC-3.1、AC-4.3 | `c38a379` → `0dc826c` |

- 每轮在 `iter-NN` 分支开发：先提交「闸门 + 测试（红）」，再提交「实现 + 证据/验收/互验/复盘/轨迹（绿）」，然后 `--no-ff` 合并回 `main`。
- 判据岗轮换：江旭丰（iter-02、iter-05）／袁慧恩（iter-03、iter-06）；集成岗相反。
- 变异：4 轮共 13 次真实「改坏 → 红 → 还原 → 绿」（见各轮 `evidence.md`）。
- 历史：旧题目「校园图书借阅管理系统」的材料保存在分支 `archive/图书借阅-2026-12-28`。

## 怎么跑

```bash
pnpm install          # 已装好可跳过（.npmrc 指向 npmmirror 预编译 better-sqlite3）
pnpm verify           # tsc --noEmit + vitest run → 5 个测试文件、19 passed
pnpm start            # http://127.0.0.1:3000，数据库默认 data/activities.sqlite

node tools/plan-check.mjs               # PRD ↔ 迭代计划 一致性
node tools/gate-check.mjs               # 4 轮闸门签字有效性
node tools/ac-coverage.mjs --iter 2     # 也可 --iter 3 / 5 / 6
node tools/trace-status.mjs --iter 6    # 轨迹摘要与哈希链
```

## 已知缺口（如实记录）

- `docs/grill/` 缺一份独立的 **needs 盘问记录**（选题 topic 盘问已通过并落盘；needs 由 topic 定稿规则与 PRD 展开，尚未补录）；
- AC-2.7 的**红证据为课程机制内豁免**（单线程同步 SQLite 下并发结果在迭代 3 已成立，无法先红），改用变异 2 反向验证，见 `docs/iter-05/gate.md` A0 与 `evidence.md`；
- 跨组互验签字、抽验单教师签字待课堂现场补签；
- 未配置 GitHub Actions/PR 流程：各轮在本地 `iter-NN` 分支提交后 `--no-ff` 合并进 `main`，本地 pre-commit 钩子跑 `gate-check` + `plan-check`；
- 并发只在单进程内验证，未做跨进程 SQLite 锁竞争压测；没有真实登录鉴权（请求头模拟身份，课程固定范围外）。
