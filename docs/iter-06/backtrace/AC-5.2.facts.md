# AC-5.2 事实清单（脚本抽取，0 token）

> ⚠ 前置缺失：测试文件没有 import 到 src/ 下的实现。本清单不可作为验收证据。

- 测试：tests/iter06.test.ts
- 实现：未找到
- Given：馆藏 3 册的《软件工程导论》；读者 A 有 1 条 pending 记录、读者 B 有 1 条已审批通过的 borrowed 记录、读者 C 有 1 条已审批并已归还的 returned 记录；管理员 M 已登录
- When：M 调用 `GET /api/borrows?status=borrowed`
- Then：返回 200；`items` 长度 1 且 `total = 1`；`items` 中每条记录的 `status` 都是 borrowed

## 分支

- 未见

## 拒绝路径 / 返回

- 未见

## 边界

- 未见

## 副作用

- 未见

## 脚本读不懂的点

- 判据里的"200"在实现里没出现

> 本清单**没有经过语义理解**：它只说"代码里有哪些形式的判断与返回"，
> 不说"这些判断是否对应判据"。后者交给 `--ask` 或人。
