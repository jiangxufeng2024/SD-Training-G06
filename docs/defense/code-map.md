# 代码导览图 · 第 6 组（社团活动报名与候补系统）

## 1. 架构一张图

```mermaid
flowchart LR
  U[组织者 / 同学<br/>请求头 x-user-id + x-user-role] --> APP[src/app.ts<br/>Fastify 路由 + 角色守卫 + 统一错误]
  APP --> SVC[src/domain/activity-service.ts<br/>ActivityService：发布/关闭/报名/取消/名单]
  APP --> SCH[src/domain/schemas.ts<br/>Zod 判据：createActivitySchema]
  SVC --> RUL[src/domain/rules.ts<br/>isRegistrationClosed / nextWaitlistSeq]
  SVC --> DB[(src/infra/db.ts<br/>SQLite：activities / registrations)]
  SVC --> ERR[src/domain/errors.ts<br/>AppError {statusCode, reason, message}]
  CFG[src/domain/config.ts<br/>limits.maxActiveSignupsPerMember = 2] --> SVC
```

## 2. 关键文件说明

| 文件 | 职责 | 关键行 |
|---|---|---|
| `src/app.ts` | Fastify 入口：`actorOf` 解析身份头（401）、`parseActivityId`（400）、统一错误翻译（AppError/ZodError/500）、7 个接口与 4 处角色守卫 | `:17`、`:45`、`:64`（发布）、`:76`（关闭）、`:82`（报名）、`:89`（名单）、`:95`（取消）、`:101`（我的记录） |
| `src/domain/activity-service.ts` | 业务全部在 `ActivityService`：发布、关闭、报名（IMMEDIATE 事务内 截止→重复→限报→名额/候补）、取消（递补+重排）、名单、我的记录 | `:72` 发布、`:91` 报名、`:104` 查重、`:108` 限报、`:136` 关闭、`:143` 名单、`:156` 取消、`:179` 我的记录、`:191` 重排、`:200` 有效报名计数 |
| `src/domain/rules.ts` | 纯函数：截止判定 `nowMs >= deadlineMs`、候补序号 `max+1` | `:10`、`:15` |
| `src/domain/schemas.ts` | Zod 判据：标题非空、容量正整数（「容量必须为正整数」）、截止时间带时区 ISO 8601 | `:3` |
| `src/domain/config.ts` | 可调参数：每人限报 2 场（待校准，见 PRD §4.3） | `:1` |
| `src/domain/types.ts` | 类型：`ActivityStatus`（open/closed）、`RegistrationStatus`（confirmed/waitlisted/cancelled）、视图类型 | 全文 |
| `src/infra/db.ts` | 建表：`activities`（`capacity >= 1`、`status` 检查）、`registrations`（状态检查、`waitlist_seq`、`UNIQUE(activity_id, member_id)`） | `:8`、`:17` |
| `src/server.ts` | 进程入口：`PORT`/`HOST`/`DB_PATH`（默认 `data/activities.sqlite`） | 全文 |

## 3. AC ↔ 测试 ↔ 实现 ↔ 变异 对照（15 条）

| AC | 测试（文件:行） | 实现位置 | 变异验证（`docs/iter-XX/evidence.md`） |
|---|---|---|---|
| AC-1.1 发布活动成功 | `tests/iter02.test.ts:71` | `activity-service.ts:72`；`app.ts:64` | —（同轮 AC-1.2/2.3 变异覆盖同一路由的 schema 与规则） |
| AC-1.2 容量 0/-1 被拒 | `tests/iter02.test.ts:92` | `schemas.ts:12`（capacity） | 迭代 2 变异 2：`.positive()`→`.min(-100)` → 500≠400 |
| AC-2.1 有名额报名成功 | `tests/iter02.test.ts:107` | `activity-service.ts:91`；`app.ts:82` | — |
| AC-2.3 截止后报名被拒 | `tests/iter02.test.ts:128` | `rules.ts:10`；`activity-service.ts:93-101` | 迭代 2 变异 1：`>=`→`>` → 201≠409 |
| AC-1.3 同学发布/关闭被拒 | `tests/iter03.test.ts:83` | `app.ts:66`、`:78` | 迭代 3 变异 4：删 close 守卫 → 200≠403 |
| AC-1.4 组织者关闭报名 | `tests/iter03.test.ts:107` | `activity-service.ts:136`；`app.ts:76` | — |
| AC-2.5 满员进候补 | `tests/iter03.test.ts:130` | `activity-service.ts:110-121` | 迭代 3 变异 2：`'waitlisted'`→`'confirmed'` |
| AC-2.6 候补按先后编号 | `tests/iter03.test.ts:148` | `rules.ts:15`；`activity-service.ts:113` | 迭代 3 变异 1：`nextSeq=1` → `expected 1 to be 2` |
| AC-4.1 组织者看完整名单 | `tests/iter03.test.ts:176` | `activity-service.ts:143`；`app.ts:89` | — |
| AC-4.2 同学看名单被拒 | `tests/iter03.test.ts:202` | `app.ts:91` | 迭代 3 变异 3：删名单守卫 → 200≠403 |
| AC-2.2 重复报名被拒 | `tests/iter05.test.ts:77` | `activity-service.ts:104-106`；`db.ts` UNIQUE | 迭代 5 变异 1/3：删查重 / 查 `'nobody'` → 500≠409 |
| AC-2.7 两人同时抢最后 1 个名额 | `tests/iter05.test.ts:121` | `activity-service.ts:92`（`.immediate()` 事务）、`:107` | 迭代 5 变异 2：`>=`→`>` → 两人都 confirmed（红证据豁免见闸门 A0） |
| AC-2.4 限报 2 场 | `tests/iter06.test.ts:91` | `activity-service.ts:108`；`config.ts:1` | 迭代 6 变异 1：`>=`→`>` → 201≠409 |
| AC-3.1 取消自动递补 | `tests/iter06.test.ts:129` | `activity-service.ts:156-176`、`:191` | 迭代 6 变异 2（删递补段 → 29≠30）、变异 3（删重排 → 2≠1） |
| AC-4.3 我的报名记录 | `tests/iter06.test.ts:165` | `activity-service.ts:179`；`app.ts:101` | 迭代 6 变异 4：`=`→`<>` → 返回他人记录 |

单元测试：`tests/unit/rules.test.ts`（4 条：截止前/整点/已关闭/候补序号），红/绿证据见 `docs/iter-02/evidence.md`。

## 4. 接口与状态口径速查

| 动作 | 角色 | 路由 | 成功 | 关键失败 |
|---|---|---|---|---|
| 发布活动 | organizer | `POST /api/activities` | 201 `{activity}` | 400 `validation_error`（容量/标题/时间）；403 `forbidden` |
| 查活动列表 | 任意已登录 | `GET /api/activities` | 200 `{items}` | 401 `unauthorized` |
| 关闭报名 | organizer | `POST /api/activities/:id/close` | 200 `{activity}` | 403 `forbidden`；404 `activity_not_found` |
| 报名 | member | `POST /api/activities/:id/registrations` | 201 `{registration}`（confirmed 或 waitlisted+seq） | 409 `registration_closed` / `already_registered` / `registration_limit` |
| 取消 | member | `POST /api/activities/:id/cancel` | 200 `{registration}`（cancelled） | 404 `registration_not_found`；403 `forbidden` |
| 完整名单 | organizer | `GET /api/activities/:id/registrations` | 200 `{items}`（confirmed + waitlisted，不含 cancelled） | 403 `forbidden`（同学，响应无 `items`） |
| 我的记录 | member | `GET /api/me/registrations` | 200 `{items}`（本人全部状态，带 `activityTitle`） | 403 `forbidden`（组织者） |

状态：活动 `open`（报名中）/ `closed`（已关闭）；报名 `confirmed`（已报名）/ `waitlisted`（候补中）/ `cancelled`（已取消）。**有效报名 = confirmed + waitlisted**（计入限报 2 场）；**我的记录 = 全部状态**（含已取消）。
