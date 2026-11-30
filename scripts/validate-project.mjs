#!/usr/bin/env node
/**
 * 核对已完成章节的落盘门。默认不改文件。
 * 未约定每章字数下限时，不因为字数判失败。
 *
 *   node scripts/validate-project.mjs <作品目录> [--json] [--write]
 *
 * --write 只回填「字数」和「字数通过」，不改章节状态。
 * 退出码：0 已完成章节均通过，1 有缺项，2 计划或路径错误。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { countNarrative, mentionsChapter, readPlan, summaryHan, summarySections } from './lib/narrative.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const writeBack = args.includes('--write');
const positionals = args.filter((arg) => arg !== '--json' && arg !== '--write');

function inside(root, relativePath) {
  const resolved = path.resolve(root, relativePath);
  const relative = path.relative(root, resolved);
  if (!relative || relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return null;
  return resolved;
}

async function readIfFile(file) {
  try {
    const stat = await fs.lstat(file);
    if (!stat.isFile() || stat.isSymbolicLink()) return { error: '不是普通文件' };
    return { text: await fs.readFile(file, 'utf8') };
  } catch (error) {
    return { error: error.code === 'ENOENT' ? '文件不存在' : error.message };
  }
}

async function main() {
  if (positionals.includes('--help') || positionals.length !== 1) {
    console.log('用法: node scripts/validate-project.mjs <作品目录> [--json] [--write]');
    return;
  }
  const root = await fs.realpath(path.resolve(positionals[0]));
  const planFile = path.join(root, '10-writing-plan.json');
  const plan = readPlan(await fs.readFile(planFile, 'utf8'));
  const minimum = plan.每章字数下限 ?? null;
  const summaryFile = await readIfFile(path.join(root, '99-chapter-summaries.md'));
  const sections = summaryFile.text ? summarySections(summaryFile.text) : [];
  const stateFile = await readIfFile(path.join(root, '08-dynamic-state.md'));
  const latestState = stateFile.text?.match(/##\s*最新章节[\s\S]*?(?=\n##\s|$)/)?.[0] || stateFile.text || '';
  const completed = plan.章节.filter((chapter) => chapter.状态 === '已完成');
  const newest = completed.reduce((max, chapter) => Math.max(max, chapter.章号), 0);
  const tasks = [];
  let passed = 0;

  for (const chapter of plan.章节) {
    if (chapter.状态 !== '已完成') continue;
    const issues = [];
    const bodyPath = inside(root, chapter.正文路径);
    const cardRelative = chapter.控制卡路径 || `control-cards/${String(chapter.章号).padStart(2, '0')}-control-card.md`;
    const cardPath = inside(root, cardRelative);
    if (!bodyPath) issues.push({ type: '路径越界', action: '正文路径必须留在作品目录内' });
    if (!cardPath) issues.push({ type: '路径越界', action: '控制卡路径必须留在作品目录内' });

    let wordCount = null;
    if (bodyPath) {
      const body = await readIfFile(bodyPath);
      if (body.error) issues.push({ type: '正文缺失', message: body.error, action: '补上已接受的正文，不要据此编造内容' });
      else {
        wordCount = countNarrative(body.text);
        chapter.字数 = wordCount;
        chapter.字数通过 = minimum == null ? null : wordCount >= minimum;
        if (minimum != null && wordCount < minimum) {
          issues.push({ type: '字数不足', action: '按扩写规则把已有因果写厚，不要另起情节注水' });
        }
      }
    }
    if (cardPath) {
      const card = await readIfFile(cardPath);
      if (card.error) issues.push({ type: '控制卡缺失', message: card.error, action: '写入本章控制卡' });
    }
    if (summaryFile.error) issues.push({ type: '摘要缺失', message: summaryFile.error, action: '创建章节摘要并写上本章' });
    else {
      const section = sections.find((item) => item.number === chapter.章号);
      const han = section ? summaryHan(section.body) : 0;
      if (!section || han < 300) {
        issues.push({ type: '摘要不足', message: `现有汉字 ${han}`, action: '在原标题下写约 300 到 500 字，包含已知、误解和未了事项' });
      }
    }
    if (chapter.章号 === newest) {
      if (stateFile.error) issues.push({ type: '状态未回写', message: stateFile.error, action: '更新动态状态' });
      else if (/尚未开写/.test(latestState)) issues.push({ type: '状态未回写', action: '正文已完成，动态状态不能仍是尚未开写' });
      else if (!mentionsChapter(latestState, chapter.章号)) issues.push({ type: '状态未回写', action: '动态状态的最新章节要写到目前最后一章' });
    }
    if (issues.length) tasks.push({ 章号: chapter.章号, 标题: chapter.标题 || '', 字数: wordCount, 下限: minimum, 问题: issues });
    else passed += 1;
  }

  if (writeBack) await fs.writeFile(planFile, `${JSON.stringify(plan, null, 2)}\n`);
  const completedCount = completed.length;
  const report = {
    项目: root,
    已完成: completedCount,
    通过: passed,
    未通过: tasks.length,
    字数下限: minimum,
    已写回字数: writeBack,
    问题: tasks,
  };
  console.log(asJson ? JSON.stringify(report, null, 2) : [
    `已完成 ${completedCount} 章，通过 ${passed}，未通过 ${tasks.length}`,
    minimum == null ? '未约定字数下限' : `字数下限 ${minimum}`,
    ...tasks.map((task) => `第${task.章号}章：${task.问题.map((issue) => issue.type).join('、')}`),
  ].join('\n'));
  process.exitCode = tasks.length ? 1 : 0;
}

main().catch((error) => {
  console.log(asJson ? JSON.stringify({ error: error.message }) : error.message);
  process.exitCode = 2;
});
