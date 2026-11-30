#!/usr/bin/env node
/**
 * 可选字数检查。没有约定下限时只报告汉字数，不以短为失败。
 *
 *   node scripts/check-wordcount.mjs <章节文件> [下限] [--json]
 *   node scripts/check-wordcount.mjs --all <章节目录> [下限] [--json]
 *
 * 退出码：0 通过或仅报告，1 低于下限，2 参数或读取错误。
 */

import fs from 'node:fs';
import path from 'node:path';
import { countNarrative } from './lib/narrative.mjs';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const positionals = args.filter((arg) => arg !== '--json');

function fail(message, code = 2) {
  const payload = asJson ? JSON.stringify({ error: message }) : message;
  console.log(payload);
  process.exitCode = code;
}

function chapterOrder(name) {
  const match = name.match(/(?:^|第)0*(\d+)/);
  return match ? Number(match[1]) : 9999;
}

function checkFile(filePath, minimum) {
  const file = path.resolve(filePath);
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return { file, exists: false, wordCount: 0, status: 'error', message: '不是普通文件' };
    const wordCount = countNarrative(fs.readFileSync(file, 'utf8'));
    const status = minimum == null || wordCount >= minimum ? 'pass' : 'fail';
    const message = minimum == null
      ? `汉字 ${wordCount}（未约定下限，仅报告）`
      : `汉字 ${wordCount}${status === 'pass' ? '，达到下限' : `，低于下限 ${minimum}`}`;
    return { file, exists: true, wordCount, status, message };
  } catch (error) {
    const message = error.code === 'ENOENT' ? '文件不存在' : `无法读取（${error.code || error.message}）`;
    return { file, exists: false, wordCount: 0, status: 'error', message };
  }
}

function printHuman(results, minimum) {
  console.log(minimum == null ? '字数报告（未约定下限）' : `字数报告（下限 ${minimum}）`);
  for (const result of results) console.log(`${result.status === 'pass' ? '通过' : result.status === 'fail' ? '不足' : '错误'}  ${result.file}  ${result.message}`);
}

if (positionals.includes('--help') || positionals.length === 0) {
  console.log('用法: node scripts/check-wordcount.mjs <章节文件> [下限] [--json]\n      node scripts/check-wordcount.mjs --all <章节目录> [下限] [--json]\n未提供下限时只报告汉字数，退出码为 0。');
} else {
  try {
    const all = positionals[0] === '--all';
    const target = all ? positionals[1] : positionals[0];
    const minText = all ? positionals[2] : positionals[1];
    if (!target || positionals.length > (all ? 3 : 2)) throw new Error('参数无效，请使用 --help');
    const minimum = minText == null ? null : Number(minText);
    if (minimum != null && (!Number.isSafeInteger(minimum) || minimum <= 0)) throw new Error('下限必须是正整数');
    let results;
    if (all) {
      if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) throw new Error('章节目录不存在');
      const names = fs.readdirSync(target).filter((name) => name.endsWith('.md')).sort((a, b) => chapterOrder(a) - chapterOrder(b) || a.localeCompare(b));
      if (names.length === 0) throw new Error('目录里没有 markdown 文件');
      results = names.map((name) => checkFile(path.join(target, name), minimum));
    } else {
      results = [checkFile(target, minimum)];
    }
    const errors = results.filter((result) => result.status === 'error').length;
    const failed = results.filter((result) => result.status === 'fail').length;
    if (asJson) console.log(JSON.stringify({ minimum, results }, null, 2));
    else printHuman(results, minimum);
    process.exitCode = errors ? 2 : failed ? 1 : 0;
  } catch (error) {
    fail(error.message);
  }
}
