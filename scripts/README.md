# 可选脚本

这些脚本帮助数汉字、预建摘要标题、核对落盘，以及打开一个只读页面。它们不是写作的前提。没有 Node，或脚本报错时，仍按 `SKILL.md` 读文件、写文件、做质量门。

需要 Node.js 18 或更高版本。脚本不调用某一种操作系统的命令行，也不绑定某一种 Agent。

作品目录由调用者传入。脚本不会扫描磁盘，也不会改写目录以外的文件。

## 字数

```bash
node scripts/check-wordcount.mjs chapters/01.md
node scripts/check-wordcount.mjs chapters/01.md 3000 --json
node scripts/check-wordcount.mjs --all chapters 3000
```

统计的是汉字。第一个含「章」的标题行不计入。未给出下限时只报告数量，退出码为 0。给出下限且不足时退出码为 1。读取失败为 2。

只有写作计划里约定了「每章字数下限」，才把不足当成问题。不要为了让脚本通过而注水。

## 预建摘要标题

```bash
node scripts/init-summaries.mjs "/作品目录的绝对路径"
```

读取 `10-writing-plan.json`，在 `99-chapter-summaries.md` 补上缺失的 `## 第NN章` 标题。已有正文摘要会保留。标题与计划冲突时不写文件，退出码为 1。

## 落盘核对

```bash
node scripts/validate-project.mjs "/作品目录的绝对路径"
node scripts/validate-project.mjs "/作品目录的绝对路径" --json --write
```

只检查状态为「已完成」的章：正文、控制卡、至少 300 字的摘要、动态状态里能找到这一章。未约定字数下限时不检查字数。

默认不修改文件。`--write` 只回填每章的「字数」和「字数通过」，不改状态，也不改正文。

脚本说缺摘要或控制卡时，去补文件。不要因为脚本失败就整章重写。内容门仍由写作流程判断，脚本看不了人物是否失真。

## 只读书房

```bash
node scripts/study/server.mjs --project "/作品目录的绝对路径"
node scripts/study/server.mjs --project "/作品目录的绝对路径" --port 5112 --detach
```

默认地址是 `http://127.0.0.1:5112`。页面只列出该目录里的真值文件、正文和控制卡，并用转义后的文本展示。拒绝除读取以外的请求。

不要在开写时自动启动。用户要求看已有章节时再开。停止时结束这一次启动的进程即可。

## 自检

`scripts/self-check.mjs` 只用临时目录验证脚本本身，不写作品，也不需要网络。开发改动脚本后可以运行：

```bash
node scripts/self-check.mjs
```
