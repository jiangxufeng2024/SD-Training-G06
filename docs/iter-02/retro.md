# retro.md · 第 2 轮复盘

## 第 2 轮（2026-12-28）

- **卡在哪 / 怎么解**：`pnpm install` 时 better-sqlite3 在 Windows 上找不到 Visual Studio 构建环境（node-gyp 报 `find VS` 失败），原生模块装不上；解法：在 `.npmrc` 与 `pnpm-workspace.yaml` 里固定 npmmirror 的预编译二进制地址并用 prebuild-install 拉取，随后 `node -e "require('better-sqlite3')(':memory:')"` 验证通过（证据：`.npmrc:2`、`pnpm-workspace.yaml:1`、trace `2026-12-28T21:27`）。
- **代价**：砍掉「同一读者对同一本书重复申请」的限制（A2b 灰区 1），本轮只按在借上限 3 本兜底。不砍就要新增一条场景与编号，和 PRD 15 条对不上，半天内也验不完。
- **下轮候选**：把「角色不符返回 403」的越权测试补进迭代 3 的 AC-3.3（已写进 `docs/整体迭代计划.md` 迭代 2 / 半天 3 行，本轮 A2b 灰区 2 已登记）。

<!-- 本轮只出现一次，未升级为规则 -->