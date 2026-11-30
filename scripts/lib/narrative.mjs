/**
 * 可选脚本共用的正文统计。技能没有 Node 时不依赖本文件。
 * 字数只数汉字，跳过第一个含「章」的标题行，并去掉围栏代码与注释。
 */

export function countHan(text) {
  return (text.match(/[\u4e00-\u9fff]/g) || []).length;
}

function stripComments(text) {
  return text.replace(/<!--[\s\S]*?-->/g, '');
}

function stripFences(text) {
  const lines = text.split(/\r?\n/);
  const kept = [];
  let fence = null;
  for (const line of lines) {
    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      continue;
    }
    const open = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (open) {
      fence = open[1];
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

export function countNarrative(markdown) {
  const cleaned = stripFences(stripComments(String(markdown).replace(/^\uFEFF/, '')));
  const lines = cleaned.split(/\r?\n/);
  const heading = lines.findIndex((line) => /^\s{0,3}#/.test(line) && line.includes('章'));
  const body = lines.slice(heading < 0 ? 0 : heading + 1).join('\n');
  const stripped = body
    .replace(/#{1,6}\s*/g, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\[(.*?)\]\([^)]*\)/g, '$1');
  return countHan(stripped);
}

export function summaryHeading(name) {
  const match = String(name).trim().match(/^第\s*(\d+)\s*章(?:[ \t:：-]+(.*))?$/);
  if (!match) return null;
  return { number: Number(match[1]), title: (match[2] || '').trim() };
}

function splitLines(text) {
  const lines = [];
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] !== '\n' && text[i] !== '\r') continue;
    lines.push({ start, text: text.slice(start, i) });
    if (text[i] === '\r' && text[i + 1] === '\n') i += 1;
    start = i + 1;
  }
  lines.push({ start, text: text.slice(start) });
  return lines;
}

export function summarySections(markdown) {
  const text = String(markdown).replace(/^\uFEFF/, '');
  const lines = splitLines(text);
  const headings = [];
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].text;
    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})\s*$/);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) fence = null;
      continue;
    }
    const open = line.match(/^ {0,3}(`{3,}|~{3,})/);
    if (open) {
      fence = open[1];
      continue;
    }
    const heading = line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*$/);
    if (heading) {
      headings.push({
        level: heading[1].length,
        name: heading[2].replace(/\s+#+$/, ''),
        line: i,
        start: lines[i].start,
      });
    }
  }
  return headings.flatMap((heading, index) => {
    const parsed = summaryHeading(heading.name);
    if (!parsed || heading.level !== 2) return [];
    const next = headings.slice(index + 1).find((item) => item.level <= heading.level);
    const end = next ? next.start : text.length;
    const body = lines.slice(heading.line + 1, next ? next.line : lines.length).map((item) => item.text).join('\n');
    return [{ ...parsed, start: heading.start, end, body }];
  });
}

const PLACEHOLDER = /^(?:待补充|待填写|待写|在此填写|暂无|无|略|同上)[。.…!！]*$/;

export function summaryHan(body) {
  const visible = String(body)
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .filter((line) => !PLACEHOLDER.test(line.trim()))
    .join('\n');
  return countHan(visible);
}

export function readPlan(raw) {
  const plan = JSON.parse(String(raw).replace(/^\uFEFF/, ''));
  if (!Array.isArray(plan.章节) || plan.章节.length === 0) {
    throw new Error('写作计划需要非空的「章节」数组');
  }
  const seen = new Set();
  for (const chapter of plan.章节) {
    if (!Number.isSafeInteger(chapter?.章号) || chapter.章号 < 1 || seen.has(chapter.章号)) {
      throw new Error('章号必须是不重复的正整数');
    }
    seen.add(chapter.章号);
    if (typeof chapter.正文路径 !== 'string' || !chapter.正文路径.trim()) {
      throw new Error(`第${chapter.章号}章缺少正文路径`);
    }
    if (chapter.标题 != null && (typeof chapter.标题 !== 'string' || /[\r\n]/.test(chapter.标题))) {
      throw new Error(`第${chapter.章号}章标题必须是单行文本`);
    }
  }
  if (plan.计划章数 != null && plan.计划章数 !== plan.章节.length) {
    throw new Error('计划章数与章节数量不一致');
  }
  const minimum = plan.每章字数下限;
  if (minimum != null && (!Number.isSafeInteger(minimum) || minimum <= 0)) {
    throw new Error('每章字数下限必须是正整数或 null');
  }
  return plan;
}

export function mentionsChapter(text, number) {
  const pattern = new RegExp(`第\\s*0*${number}\\s*章|章号\\s*[:：]\\s*${number}(?!\\d)`);
  return pattern.test(String(text));
}
