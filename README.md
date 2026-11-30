# novel-skill

一套可安装的中文小说技能。它用来构思、续写和润色长篇或中短篇：先对齐人物与世界观，交付可读的故事概要，再按章节控制卡写作，并把事实写回项目文件，避免写着写着人设、规则和线索互相改口。

技能不绑定某一种操作系统，也不绑定某一种提问工具。没有脚本、没有书房，仍然可以按 `SKILL.md` 写完一本书。

## 它做什么

- 开书时一次问一个问题；你已经把设定说清时，直接展示提取结果
- 你带来现成设定和角色时，锁定这些正史，不另起一套人物和世界
- 动笔前先给你可读的故事概要和人物档案，确认或按你的修改稿继续
- 每一章要有使命、有变化或加重的压力、有余波。安静章成立，钩子只是可用工具
- 默认一个人按顺序写，写一章、回写一章。连写时不逐章打断你，但发现漂移会停下来修
- 质量看人物、逻辑、主题和原创性。字数只在你们约定了下限时才检查，不为凑字数注水

## 安装

本仓库就是技能包，根目录的 `SKILL.md` 是入口。把整个目录放到技能目录下，文件夹名用 `novel-skill`。

用户级（对本机各项目可用）：

```text
~/.cursor/skills/novel-skill/
```

只对某一个工程可用：

```text
<你的项目>/.cursor/skills/novel-skill/
```

装好后新开一段对话，直接说明要写的小说，或写「使用 novel-skill」。其他能读取 `SKILL.md` 的 Agent 也可以把本目录当作技能根目录，不需要额外的启动器。

Windows、macOS 和 Linux 都是同一套文件。不要把技能复制进某一家工具的专有脚本目录里再改一版。

## 作品目录

技能仓库里只有空模板，没有示例长篇。请指定一个单独的作品目录，本轮只写那里。

```text
我的小说/
├── 00-project-overview.md      # 总览与可读故事概要
├── 01-theme-and-proposition.md
├── 02-worldbuilding.md         # 世界规则与事实词典
├── 03-cast-bible.md
├── 04-relationship-map.md
├── 05-main-plotlines.md
├── 06-foreshadow-ledger.md
├── 07-chapter-roadmap.md       # 内部路线图
├── 08-dynamic-state.md         # 写到哪、谁变成什么样
├── 09-style-guide.md           # 文风；第一章后回填校准段
├── 10-writing-plan.json        # 章节状态与断点
├── 99-chapter-summaries.md
├── chapters/
├── control-cards/
└── logs/writing-log.md
```

各文件怎么填，见 `references/canon/`。

## 可选脚本

需要 Node.js 18 或更高版本。脚本失败时，技能仍按文档写作。

```bash
node scripts/check-wordcount.mjs chapters/01.md 3000
node scripts/init-summaries.mjs "/作品目录的绝对路径"
node scripts/validate-project.mjs "/作品目录的绝对路径"
node scripts/study/server.mjs --project "/作品目录的绝对路径"
```

字数脚本在你没有约定下限时只报告字数，不会判失败。书房只读，不会改文件，也不会去磁盘上寻找别的作品。说明见 `scripts/README.md`。

## 目录

| 路径 | 内容 |
| --- | --- |
| `SKILL.md` | 总控：阶段、硬规则、何时读哪份资料 |
| `references/flows/` | 对齐、设计、落盘、逐章、验收回写、断点续写 |
| `references/canon/` | 真值模板 |
| `references/craft/` | 精简后的中文技法 |
| `references/style-modules/` | 风格模块，按章选用 |
| `scripts/` | 可选的字数、校验、摘要预建和只读书房 |

## 来源与许可

本技能改写自两份同为 MIT 许可的技能，并保留双方版权：

- Novel Control Station，版权 jingt
- chinese-novelist skill，版权 PenglongHuang

详见 `LICENSE`。技能文档不包含任何一部具体作品的情节、角色或文风，也没有某一科幻或黑暗哥特宇宙的专属模块。
