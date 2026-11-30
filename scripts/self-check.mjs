#!/usr/bin/env node
/**
 * 验证可选脚本。使用临时目录，不接触真实作品。
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const node = process.execPath;

function run(script, args) {
  return new Promise((resolve) => {
    const child = spawn(node, [path.join(root, script), ...args], { encoding: 'utf8' });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const han = (text) => (text.match(/[\u4e00-\u9fff]/g) || []).length;
const paragraph = '店主为了保住还开着的铺子，连夜改了账，徒弟因此不再信他口头上的清白。';
const summary = paragraph.repeat(20);
assert(han(summary) >= 300, '自检摘要样本不足 300 字');

const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'novel-skill-'));
try {
  await fs.mkdir(path.join(dir, 'chapters'));
  await fs.mkdir(path.join(dir, 'control-cards'));
  const plan = {
    版本: 1,
    书名: '自检',
    项目路径: dir,
    计划章数: 2,
    每章字数下限: null,
    状态: '连写中',
    写作方式: '串行',
    创建时间: '2026-01-01T00:00:00.000Z',
    更新时间: '2026-01-01T00:00:00.000Z',
    章节: [
      { 章号: 1, 标题: '开市', 正文路径: 'chapters/01.md', 控制卡路径: 'control-cards/01-control-card.md', 状态: '已完成', 字数: null, 字数通过: null, 返工次数: 0 },
      { 章号: 2, 标题: '', 正文路径: 'chapters/02.md', 控制卡路径: 'control-cards/02-control-card.md', 状态: '待写', 字数: null, 字数通过: null, 返工次数: 0 },
    ],
  };
  await fs.writeFile(path.join(dir, '10-writing-plan.json'), `${JSON.stringify(plan, null, 2)}\n`);
  await fs.writeFile(path.join(dir, 'chapters/01.md'), `# 第01章 开市\n\n${paragraph}\n`);
  await fs.writeFile(path.join(dir, 'control-cards/01-control-card.md'), '# 章节控制卡\n\n章号：1\n');
  await fs.writeFile(path.join(dir, '08-dynamic-state.md'), '# 动态状态\n\n## 最新章节\n\n- 章号：1\n');
  await fs.writeFile(path.join(dir, '99-chapter-summaries.md'), `# 章节摘要\n\n## 第01章 开市\n\n太短。\n`);

  const counted = await run('check-wordcount.mjs', [path.join(dir, 'chapters/01.md'), '--json']);
  assert(counted.code === 0, `无下限时应通过：${counted.stdout}`);
  const short = await run('check-wordcount.mjs', [path.join(dir, 'chapters/01.md'), '5000']);
  assert(short.code === 1, '低于下限应失败');

  const early = await run('validate-project.mjs', [dir, '--json']);
  assert(early.code === 1 && early.stdout.includes('摘要不足'), `摘要不足应失败：${early.stdout}`);

  await fs.writeFile(path.join(dir, '99-chapter-summaries.md'), `# 章节摘要\n\n## 第01章 开市\n\n${summary}\n`);
  const ok = await run('validate-project.mjs', [dir, '--json', '--write']);
  assert(ok.code === 0, `落盘门应通过：${ok.stdout}${ok.stderr}`);
  const written = JSON.parse(await fs.readFile(path.join(dir, '10-writing-plan.json'), 'utf8'));
  assert(written.章节[0].字数 > 0, '应回填字数');
  assert(written.章节[0].字数通过 === null, '未约定下限时字数通过应为 null');
  assert(written.章节[0].状态 === '已完成', '核对脚本不能改状态');

  const newer = structuredClone(written);
  newer.章节[1].状态 = '已完成';
  newer.章节[1].标题 = '次日';
  await fs.mkdir(path.join(dir, 'chapters'), { recursive: true });
  await fs.writeFile(path.join(dir, 'chapters/02.md'), `# 第02章 次日\n\n${paragraph}\n`);
  await fs.writeFile(path.join(dir, 'control-cards/02-control-card.md'), '# 章节控制卡\n\n章号：2\n');
  await fs.writeFile(path.join(dir, '08-dynamic-state.md'), '# 动态状态\n\n## 最新章节\n\n- 章号：2\n');
  await fs.writeFile(path.join(dir, '99-chapter-summaries.md'), `# 章节摘要\n\n## 第01章 开市\n\n${summary}\n\n## 第02章 次日\n\n${summary}\n`);
  await fs.writeFile(path.join(dir, '10-writing-plan.json'), `${JSON.stringify(newer, null, 2)}\n`);
  const both = await run('validate-project.mjs', [dir, '--json']);
  assert(both.code === 0, `只保留最新章号时，较早的已完成章仍应通过：${both.stdout}`);
  await fs.writeFile(path.join(dir, '10-writing-plan.json'), `${JSON.stringify(written, null, 2)}\n`);
  await fs.writeFile(path.join(dir, '08-dynamic-state.md'), '# 动态状态\n\n## 最新章节\n\n- 章号：1\n');
  await fs.writeFile(path.join(dir, '99-chapter-summaries.md'), `# 章节摘要\n\n## 第01章 开市\n\n${summary}\n`);

  const seeded = await fs.readFile(path.join(dir, '99-chapter-summaries.md'), 'utf8');
  const init = await run('init-summaries.mjs', [dir]);
  assert(init.code === 0, init.stdout);
  const after = await fs.readFile(path.join(dir, '99-chapter-summaries.md'), 'utf8');
  assert(after.includes(summary.trim()), '预建标题不能覆盖已有摘要');
  assert(after.includes('## 第02章'), '应补上缺失标题');
  assert(after.startsWith(seeded.slice(0, 12)), '原文开头应保留');

  const conflictPlan = structuredClone(written);
  conflictPlan.章节[0].标题 = '另一个名字';
  await fs.writeFile(path.join(dir, '10-writing-plan.json'), `${JSON.stringify(conflictPlan, null, 2)}\n`);
  const conflict = await run('init-summaries.mjs', [dir]);
  assert(conflict.code === 1, '标题冲突不能写文件');

  const server = spawn(node, [path.join(root, 'study/server.mjs'), '--project', dir, '--port', '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const address = await new Promise((resolve, reject) => {
    let buffer = '';
    const timer = setTimeout(() => reject(new Error(`书房未启动：${buffer}`)), 8000);
    server.stdout.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const match = buffer.match(/书房地址 http:\/\/127\.0\.0\.1:(\d+)/);
      if (match) {
        clearTimeout(timer);
        resolve(Number(match[1]));
      }
    });
  });
  const home = await fetch(`http://127.0.0.1:${address}/`);
  const homeText = await home.text();
  assert(home.status === 200, '书房首页应可打开');
  assert(!homeText.includes('00-project-overview.md'), '缺席文件不应出现在书房');
  await fs.access(path.join(dir, '00-project-overview.md')).then(() => { throw new Error('书房不应创建文件'); }, () => {});
  const chapter = await fetch(`http://127.0.0.1:${address}/read?path=${encodeURIComponent('chapters/01.md')}`);
  const chapterText = await chapter.text();
  assert(chapter.status === 200 && chapterText.includes('店主'), '应能阅读正文');
  assert(!chapterText.includes('<script'), '正文应以文本展示');
  const escape = await fetch(`http://127.0.0.1:${address}/read?path=${encodeURIComponent('../package.json')}`);
  assert(escape.status === 403 || escape.status === 400, `越界读取应被拒绝，实际 ${escape.status}`);
  const posted = await fetch(`http://127.0.0.1:${address}/`, { method: 'POST' });
  assert(posted.status === 405, '写请求应被拒绝');
  await new Promise((resolve) => {
    server.once('exit', resolve);
    server.kill();
  });

  console.log('自检通过');
} finally {
  await fs.rm(dir, { recursive: true, force: true });
}
