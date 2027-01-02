export const PRESERVED_HTML_COMMENT_RE = /^<!--\s*(?:flywheel-(?:promoted-rules|exemplars|staged-rules)-(?:start|end)|reference-loading:(?:start|end)|patterns:(?:catalog|profiles)|contents:(?:start|end)|avoid-ai-writing:ignore-(?:start|end))\s*-->$/i;

const FENCE_OPEN_RE = /^ {0,3}(`{3,}|~{3,})/;
const FENCE_CLOSE_RE = /^ {0,3}(?:`{3,}|~{3,})[ \t]*$/;

function matchFence(line, fence) {
  const fenceMatch = FENCE_OPEN_RE.exec(line);
  if (!fenceMatch) return { matched: false, fence };
  const ch = fenceMatch[1][0];
  const len = fenceMatch[1].length;
  // Per CommonMark, a backtick fence info string cannot contain backticks;
  // otherwise ```foo``` is a single-line inline code span.
  if (!fence) {
    if (ch === '`' && line.slice(fenceMatch[0].length).includes('`')) {
      return { matched: false, fence };
    }
    return { matched: true, fence: { char: ch, len } };
  }
  if (fence.char === ch && len >= fence.len && FENCE_CLOSE_RE.test(line)) {
    return { matched: true, fence: null };
  }
  return { matched: true, fence };
}

function findExactBacktickRun(str, startCol, tickLen) {
  let pos = startCol;
  while (pos < str.length) {
    const idx = str.indexOf('`', pos);
    if (idx === -1) return -1;
    let runEnd = idx + 1;
    while (runEnd < str.length && str[runEnd] === '`') runEnd++;
    if (runEnd - idx === tickLen) return idx;
    pos = runEnd;
  }
  return -1;
}

function findClosingBacktickRun(lines, startLine, startCol, tickLen) {
  const sameLine = findExactBacktickRun(lines[startLine], startCol, tickLen);
  if (sameLine !== -1) return { lineIdx: startLine, endCol: sameLine + tickLen };
  for (let l = startLine + 1; l < lines.length; l++) {
    const candidate = lines[l];
    if (candidate.trim() === '') return null;
    if (FENCE_OPEN_RE.test(candidate)) return null;
    const found = findExactBacktickRun(candidate, 0, tickLen);
    if (found !== -1) return { lineIdx: l, endCol: found + tickLen };
  }
  return null;
}

function hasClosingComment(lines, startLine) {
  let fence = null;
  for (let l = startLine; l < lines.length; l++) {
    const line = lines[l];
    const fenceResult = matchFence(line, fence);
    if (fenceResult.matched) {
      fence = fenceResult.fence;
      continue;
    }
    if (fence) continue;
    if (line.indexOf('-->') !== -1) return true;
  }
  return false;
}

function stripHtmlCommentsPass(text) {
  if (!text.includes('<!--')) return { text, needsRerun: false };
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let fence = null;
  let inComment = false;
  let commentLineRemoved = false;
  let removedAny = false;
  let exposedFence = false;
  let createdCommentOpen = false;

  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    let line = lines[lineIdx];
    const fenceResult = matchFence(line, fence);
    if (fenceResult.matched) {
      fence = fenceResult.fence;
      out.push(line);
      commentLineRemoved = false;
      continue;
    }
    if (fence) {
      out.push(line);
      continue;
    }

    let wasInComment = inComment;
    let res = '';
    let i = 0;
    let changed = false;

    while (i < line.length) {
      if (inComment) {
        const endIdx = line.indexOf('-->', i);
        if (endIdx === -1) {
          changed = true;
          break;
        }
        inComment = false;
        changed = true;
        i = endIdx + 3;
        continue;
      }
      const ch = line[i];
      if (ch === '`') {
        let tickEnd = i;
        while (tickEnd < line.length && line[tickEnd] === '`') tickEnd++;
        const tickLen = tickEnd - i;
        const closeMatch = findClosingBacktickRun(lines, lineIdx, tickEnd, tickLen);
        if (closeMatch) {
          if (closeMatch.lineIdx === lineIdx) {
            res += line.slice(i, closeMatch.endCol);
            i = closeMatch.endCol;
            continue;
          }
          // Multi-line inline code span within the same paragraph: preserve verbatim.
          res += line.slice(i);
          if (changed) {
            removedAny = true;
            const emitted = wasInComment ? res : res.replace(/[ \t]+$/, '');
            if (FENCE_OPEN_RE.test(emitted)) exposedFence = true;
            if (emitted.includes('<!--') && !line.includes('<!--')) createdCommentOpen = true;
            out.push(emitted);
          } else {
            out.push(res);
          }
          commentLineRemoved = false;
          for (let mid = lineIdx + 1; mid < closeMatch.lineIdx; mid++) {
            out.push(lines[mid]);
          }
          lineIdx = closeMatch.lineIdx;
          line = lines[lineIdx];
          res = line.slice(0, closeMatch.endCol);
          i = closeMatch.endCol;
          changed = false;
          wasInComment = false;
          continue;
        }
        res += line.slice(i, tickEnd);
        i = tickEnd;
        continue;
      }
      if (ch === '<' && line.startsWith('<!--', i)) {
        const endIdx = line.indexOf('-->', i + 4);
        if (endIdx === -1) {
          if (hasClosingComment(lines, lineIdx + 1)) {
            inComment = true;
            changed = true;
            break;
          }
          // Unclosed `<!--` with no matching `-->` outside fenced code blocks: keep literal.
          res += '<!--';
          i += 4;
          continue;
        }
        const token = line.slice(i, endIdx + 3);
        if (PRESERVED_HTML_COMMENT_RE.test(token)) {
          res += token;
          i = endIdx + 3;
          continue;
        }
        changed = true;
        const beforeSpace = res.length > 0 && (res.endsWith(' ') || res.endsWith('\t'));
        const after = line.slice(endIdx + 3);
        const afterSpace = after.startsWith(' ') || after.startsWith('\t');
        const beforePunct = after.length > 0 && /^[,.;:!?)\]]/.test(after);
        if (beforeSpace && beforePunct) {
          res = res.replace(/[ \t]+$/, '');
        } else if (beforeSpace && afterSpace) {
          i = endIdx + 3 + (after.match(/^[ \t]+/)?.[0].length || 0);
          continue;
        }
        i = endIdx + 3;
        continue;
      }
      res += ch;
      i++;
    }

    if (changed) {
      removedAny = true;
      if (res.trim() === '') {
        commentLineRemoved = true;
        continue;
      }
      const emitted = wasInComment ? res : res.replace(/[ \t]+$/, '');
      if (FENCE_OPEN_RE.test(emitted)) exposedFence = true;
      if (emitted.includes('<!--')) createdCommentOpen = true;
      out.push(emitted);
      commentLineRemoved = false;
      continue;
    }
    if (commentLineRemoved && line === '' && out.length > 0 && out[out.length - 1] === '') {
      continue;
    }
    out.push(res);
    commentLineRemoved = false;
  }

  return {
    text: out.join(eol),
    needsRerun: removedAny && (exposedFence || createdCommentOpen),
  };
}

export function stripHtmlComments(text) {
  if (!text.includes('<!--')) return text;
  let current = text;
  for (let pass = 0; pass < 32; pass++) {
    const result = stripHtmlCommentsPass(current);
    if (result.text === current) return current;
    current = result.text;
    if (!result.needsRerun) return current;
  }
  return current;
}
