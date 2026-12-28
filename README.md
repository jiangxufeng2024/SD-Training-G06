# SD-Training-G06 · 校园图书借阅管理系统

> 大数据与人工智能学院 · 人工智能专业 · 《软件开发项目实训》第 6 组
> 成员：江旭丰（2024010940423）、袁慧恩（20240109410）
> 迭代四轮：iter-02（录入与借阅）、iter-03（审批）、iter-05（归还与续借）、iter-06（查询筛选与逾期边界）

## 运行

```bash
pnpm install        # 依赖（better-sqlite3 已配 npmmirror 预编译二进制，见 .npmrc）
pnpm verify         # tsc --noEmit && vitest run，应为 22 passed
pnpm start          # 启动服务，默认 http://127.0.0.1:3000，数据库 data/library.sqlite
```

环境变量：`PORT`、`HOST`、`DB_PATH`。

## 角色与接口

请求头 `x-user-id` 标识用户、`x-user-role` 取 `reader` 或 `admin`（缺失返回 401 `unauthorized`）。

| 方法 | 路径 | 角色 | 说明 | AC |
|---|---|---|---|---|
| POST | /api/books | admin | 录入图书（totalCopies ≥ 1） | AC-1.1 / AC-1.2 |
| GET | /api/books?isbn= | 任意登录 | 按 ISBN 查图书 | — |
| POST | /api/borrows | reader | 发起借阅（有库存且未归还数 < 3） | AC-2.1~2.3 |
| POST | /api/borrows/:id/approve | admin | 通过审批，到期日 = 审批日 + 30 天 | AC-3.1 / AC-3.3 |
| POST | /api/borrows/:id/reject | admin | 驳回（reason 必填），返还库存 | AC-3.2 / AC-3.3 |
| POST | /api/borrows/:id/return | 本人 reader | 归还，返还库存 | AC-4.1 / AC-4.2 |
| POST | /api/borrows/:id/renew | 本人 reader | 续借一次，+30 天；逾期不可续 | AC-4.3 / AC-4.4 / 回归 |
| GET | /api/borrows | reader（仅自己）/ admin | status 筛选 + page/pageSize 分页，每条带 overdue | AC-5.1~5.3 |

错误统一返回 `{ reason, message }`：`validation_error` 400、`unauthorized` 401、`forbidden` 403、`not_found` 404、`no_stock` 409、`borrow_limit` 409、`invalid_state` 409、`renew_limit` 409、`overdue` 409。

## 目录

- `src/domain/`：类型、配置、错误、规则（`rules.ts`）、校验（`schemas.ts`）、业务（`library.ts`）
- `src/infra/db.ts`：better-sqlite3 打开与建表
- `src/app.ts`：Fastify 路由与错误处理；`src/server.ts`：进程入口
- `tests/`：`iter02/03/05/06.test.ts`（15 条 AC，`// @ac` 标注）+ `unit/rules.test.ts`
- `docs/`：选题说明、需求文档（PRD）、整体迭代计划、grill 盘问记录、每轮 6 件套（gate/evidence/acceptance-record/peer-review/retro/spot-check）、trace 轨迹、agent-notes、答辩材料
- `tools/`：课程脚手架（闸门签字、覆盖率、抽验、轨迹等）

## 迭代与验收标准（15 条）

| 轮次 | 半天 | 主题 | AC | 判据岗 / 集成岗 |
|---|---|---|---|---|
| iter-02 | 半天 2 | 图书录入与借阅申请 | AC-1.1、1.2、2.1、2.2、2.3 | 江旭丰 / 袁慧恩 |
| iter-03 | 半天 3 | 借阅审批（通过 / 驳回） | AC-3.1、3.2、3.3 | 袁慧恩 / 江旭丰 |
| iter-05 | 半天 5 | 归还与续借 | AC-4.1~4.4 | 江旭丰 / 袁慧恩 |
| iter-06 | 半天 6 | 查询筛选与逾期边界（收口） | AC-5.1、5.2、5.3 | 袁慧恩 / 江旭丰 |

过程记录：`docs/trace/iter-*.jsonl`（哈希链，`node tools/trace-status.mjs` 校验）、`docs/defense/`（演示脚本、代码地图、答辩前置单）。