# agent-notes · 袁慧恩（20240109410）

> 与仓库根目录 `agent-notes.md` 同步的本文件，只保留袁慧恩本人的记录。

## 第 2 轮 · 袁慧恩

1. **我让 agent 做了什么**：跑第 2 轮验收测试与 `node tools/ac-coverage.mjs --iter 2`，生成抽验单 `docs/iter-02/spot-check-2026-12-29-015210-lcim.md`，并核对 `evidence.md` 的红/绿/变异记录。
2. **它错在哪**：`evidence.md` 第一版只把两次变异写成正文描述，漏了 `<!-- ev AC-1.2 mutation ... -->` 标记，ac-coverage 会报「本轮没有变异记录」；另外变异 2 写成了「容量被放行返回 201」，实际是数据库 CHECK 拦成 500。
3. **我怎么发现的**：先读抽验单里「本轮有变异记录：是/否」一栏发现缺标记，再跑 `node tools/ac-coverage.mjs --iter 2` 看到 C5 提示；按测试输出原文 `expected 500 to be 400` 改正变异 2 说明，补上 mutation 标记并重跑，结果「4 条 AC 全过」（时间 2026-12-29T09:52）。
