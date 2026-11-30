#!/usr/bin/env node
/**
 * 按 10-writing-plan.json 预建 99-chapter-summaries.md 的章标题。
 * 只补缺失标题，不覆盖已有摘要。标题冲突时不写文件。
 *
 *   node scripts/init-summaries.mjs <作品目录> [--json]
 *
 * 退出码：0 成功，1 标题冲突，2 参数或文件错误。
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { readPlan, summarySections } from './lib/narrative.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const positionals = args.filter((arg) => arg !== '--json');

function emit(payload, code = 0) {
  console.log(asJson ? JSON.stringify(payload, null, 2) : payload.text || payload.error);
  process.exitCode = code;
}

function headingFor(chapter) {
  const number = String(chapter.章号).padStart(2, '0');
  return chapter.标题?.trim() ? `## 第${number}章 ${chapter.标题.trim()}` : `## 第${number}章`;
}

function newlineOf(text) {
  return text.includes('\r\n') ? '\r\n' : '\n';
}

async function main() {
  if (positionals.includes('--help') || positionals.length !== 1) {
    emit({ text: '用法: node scripts/init-summaries.mjs <作品目录> [--json]' });
    return;
  }
  const root = await fs.realpath(path.resolve(positionals[0]));
  const plan = readPlan(await fs.readFile(path.join(root, '10-writing-plan.json'), 'utf8'));
  const file = path.join(root, '99-chapter-summaries.md');
  let original = '';
  try {
    original = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const existing = summarySections(original);
  const issues = [];
  const seen = new Set();
  for (const section of existing) {
    if (seen.has(section.number)) issues.push(`第${section.number}章标题重复`);
    seen.add(section.number);
    const planned = plan.章节.find((chapter) => chapter.章号 === section.number);
    if (!planned) issues.push(`第${section.number}章不在写作计划中`);
    else if (section.title && planned.标题?.trim() && section.title !== planned.标题.trim()) {
      issues.push(`第${section.number}章标题与计划不一致`);
    }
  }
  if (issues.length) {
    emit({ text: issues.join('\n'), issues, file, action: 'unchanged' }, 1);
    return;
  }
  const nl = newlineOf(original || '\n');
  let text = original;
  if (!text) text = `# 章节摘要${nl}${nl}`;
  const present = summarySections(text);
  const inserts = [];
  for (const chapter of [...plan.章节].sort((a, b) => a.章号 - b.章号)) {
    if (present.some((section) => section.number === chapter.章号)) continue;
    const next = present.find((section) => section.number > chapter.章号);
    const at = next ? next.start : text.length;
    const block = `${headingFor(chapter)}${nl}${nl}`;
    inserts.push({ at, block });
  }
  inserts.sort((a, b) => b.at - a.at);
  for (const insert of inserts) {
    const prefix = insert.at > 0 && !/[\r\n]$/.test(text.slice(0, insert.at)) ? `${nl}${nl}` : '';
    text = text.slice(0, insert.at) + prefix + insert.block + text.slice(insert.at);
  }
  const action = text === original ? 'unchanged' : original ? 'updated' : 'created';
  if (text !== original) await fs.writeFile(file, text.endsWith('\n') ? text : `${text}\n`);
  emit({
    text: `${file}\n${action}，计划 ${plan.章节.length} 章`,
    file,
    action,
    chapters: plan.章节.length,
    issues: [],
  });
}

main().catch((error) => emit({ error: error.message, text: `错误：${error.message}` }, 2));
