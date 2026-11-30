#!/usr/bin/env node
/**
 * 可选的只读书房。只打开用户指定的一个作品目录，不扫描磁盘，不写文件。
 *
 *   node scripts/study/server.mjs --project <作品目录> [--port 5112] [--host 127.0.0.1]
 *   加上 --detach 时在后台监听，并打印地址。
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);

function value(flag) {
  const index = args.indexOf(flag);
  return index < 0 ? null : args[index + 1];
}

function inside(root, relativePath) {
  const resolved = path.resolve(root, relativePath);
  const relative = path.relative(root, resolved);
  if (relative.startsWith('..') || path.isAbsolute(relative)) return null;
  return resolved;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function listFiles(root) {
  const wanted = [
    '00-project-overview.md',
    '01-theme-and-proposition.md',
    '02-worldbuilding.md',
    '03-cast-bible.md',
    '04-relationship-map.md',
    '05-main-plotlines.md',
    '06-foreshadow-ledger.md',
    '07-chapter-roadmap.md',
    '08-dynamic-state.md',
    '09-style-guide.md',
    '10-writing-plan.json',
    '99-chapter-summaries.md',
  ];
  const found = [];
  for (const name of wanted) {
    try {
      const stat = await fsp.lstat(path.join(root, name));
      if (stat.isFile() && !stat.isSymbolicLink()) found.push(name);
    } catch {
      /* 缺文件就跳过，不创建。 */
    }
  }
  for (const dir of ['chapters', 'control-cards', 'logs']) {
    let names = [];
    try {
      names = await fsp.readdir(path.join(root, dir));
    } catch {
      continue;
    }
    for (const name of names.sort()) {
      if (!name.endsWith('.md') && !name.endsWith('.json')) continue;
      const relative = path.join(dir, name);
      try {
        const stat = await fsp.lstat(path.join(root, relative));
        if (stat.isFile() && !stat.isSymbolicLink()) found.push(relative.split(path.sep).join('/'));
      } catch {
        /* 忽略读不到的条目。 */
      }
    }
  }
  return found;
}

function page(title, body) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; font: 16px/1.7 "Source Han Serif SC", "Noto Serif CJK SC", serif; color: #1c1915; background: #f6f1e7; }
  header, main { max-width: 48rem; margin: 0 auto; padding: 1.5rem; }
  header { border-bottom: 1px solid #d8cfc0; }
  a { color: #6b3a2a; }
  li { margin: 0.35rem 0; }
  pre { white-space: pre-wrap; font: inherit; }
  .note { color: #6d645b; font-size: 0.92rem; }
</style>
<header>
  <h1>书房</h1>
  <p class="note">只读。刷新页面可看到文件的新内容。本页不修改作品。</p>
</header>
<main>${body}</main>
</html>`;
}

async function start(root, host, port) {
  const server = http.createServer(async (request, response) => {
    const method = request.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', allow: 'GET, HEAD' });
      response.end('书房只读');
      return;
    }
    try {
      const url = new URL(request.url || '/', 'http://127.0.0.1');
      if (url.pathname === '/') {
        const files = await listFiles(root);
        const links = files.map((file) => `<li><a href="/read?path=${encodeURIComponent(file)}">${escapeHtml(file)}</a></li>`).join('');
        const html = page('书房', `<p>${escapeHtml(root)}</p><ul>${links || '<li>这个目录里还没有可阅读的真值文件。</li>'}</ul>`);
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(method === 'HEAD' ? undefined : html);
        return;
      }
      if (url.pathname === '/read') {
        const relative = url.searchParams.get('path') || '';
        if (!relative || relative.includes('\0')) throw Object.assign(new Error('路径无效'), { status: 400 });
        const file = inside(root, relative);
        if (!file || !/\.(md|json)$/i.test(file)) throw Object.assign(new Error('只能阅读 markdown 和 json'), { status: 403 });
        const stat = await fsp.lstat(file);
        if (!stat.isFile() || stat.isSymbolicLink()) throw Object.assign(new Error('不是普通文件'), { status: 404 });
        const text = await fsp.readFile(file, 'utf8');
        const html = page(relative, `<p><a href="/">返回</a></p><h2>${escapeHtml(relative)}</h2><pre>${escapeHtml(text)}</pre>`);
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(method === 'HEAD' ? undefined : html);
        return;
      }
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      response.end('没有这一页');
    } catch (error) {
      const status = error.status || (error.code === 'ENOENT' ? 404 : 500);
      response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(status === 404 ? '文件不存在' : error.message || '读取失败');
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const address = server.address();
  const actualPort = typeof address === 'object' && address ? address.port : port;
  fs.writeSync(1, `书房地址 http://${host}:${actualPort}\n`);
  return server;
}

async function main() {
  if (args.includes('--help') || !value('--project')) {
    console.log('用法: node scripts/study/server.mjs --project <作品目录> [--port 5112] [--host 127.0.0.1] [--detach]');
    process.exitCode = args.includes('--help') ? 0 : 2;
    return;
  }
  if (args.includes('--detach')) {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), ...args.filter((arg) => arg !== '--detach')], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let buffer = '';
    const done = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('书房未能在时限内启动')), 8000);
      child.stdout.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        const line = buffer.split('\n').find((item) => item.startsWith('书房地址'));
        if (line) {
          clearTimeout(timer);
          resolve(line);
        }
      });
      child.on('exit', (code) => {
        if (!buffer.includes('书房地址')) {
          clearTimeout(timer);
          reject(new Error(buffer.trim() || `书房退出，代码 ${code}`));
        }
      });
    });
    const line = await done;
    console.log(line);
    child.unref();
    return;
  }
  const root = await fsp.realpath(path.resolve(value('--project')));
  const stat = await fsp.stat(root);
  if (!stat.isDirectory()) throw new Error('作品路径必须是目录');
  const host = value('--host') || '127.0.0.1';
  const port = value('--port') ? Number(value('--port')) : 5112;
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('端口无效');
  await start(root, host, port);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
