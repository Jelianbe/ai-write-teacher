#!/usr/bin/env node
/**
 * 四闸强制门禁（pre-commit hook 入口）
 *
 * 闸1: tsc --noEmit       — TypeScript 0 错误
 * 闸2: eslint              — ESLint 0 problems
 * 闸3: jest                — 受影响测试全绿（按 staged 文件智能选择，回退到全量）
 * 闸4: check-doc-sync      — 文档同步一致性 0 冲突
 *
 * 任一闸失败 → 阻止 git commit。
 * 用法：node scripts/run-gates.js
 */
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const isTTY = process.stdout.isTTY;

function log(msg) { console.log(msg); }
function gateStart(name) { log(`\n━━━ ${name} ━━━`); }
function gatePass(name) { log(`\x1b[32m✓ ${name} 通过\x1b[0m`); }
function gateFail(name) { log(`\x1b[31m✗ ${name} 失败\x1b[0m`); }

function run(cmd, args, opts = {}) {
  const result = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    ...opts,
  });
  return result.status === 0;
}

// ---------- 闸1: tsc ----------
function gate1_tsc() {
  gateStart('闸1: TypeScript 编译');
  const ok = run('npx', ['tsc', '--noEmit']);
  if (ok) gatePass('闸1: tsc');
  else gateFail('闸1: tsc');
  return ok;
}

// ---------- 闸2: ESLint ----------
function gate2_eslint() {
  gateStart('闸2: ESLint');
  const ok = run('npx', ['eslint', 'src/', '--ext', '.ts,.tsx']);
  if (ok) gatePass('闸2: ESLint');
  else gateFail('闸2: ESLint');
  return ok;
}

// ---------- 闸3: Jest ----------
// 智能选择测试范围：用 jest 原生 --findRelatedTests
// - 传 staged 的 src/ 下 .ts/.tsx 文件 → jest 自动找对应测试
// - 文件数过多（>80，防 cmd.exe 8191 字符限制）→ 回退到全量 jest
// - 无 src/ 文件 → 全量 jest
// - 路径含 glob 特殊字符（如 (tabs)）→ 回退到全量 jest
// - --findRelatedTests 找到 0 个测试（测试不 import 源文件，如纯逻辑测试）→ 回退到全量 jest
function gate3_jest() {
  gateStart('闸3: Jest');

  // 取 staged 文件
  const stagedRes = spawnSync('git', ['diff', '--cached', '--name-only', '--diff-filter=AM'], {
    cwd: ROOT,
    encoding: 'utf8',
    shell: process.platform === 'win32',
  });
  const staged = (stagedRes.stdout || '').split('\n').map(s => s.trim()).filter(Boolean);

  // 过滤 src/ 下的 .ts/.tsx 文件（包括测试文件本身）
  const srcFiles = staged.filter(f =>
    f.startsWith('src/') && /\.(ts|tsx)$/.test(f)
  );

  // 检测路径中是否含 glob 特殊字符（如 expo-router 的 (tabs) (group) 目录）
  // jest --findRelatedTests 会把这些路径当 glob 解析，导致 "No files found"
  const GLOB_CHARS = /[()*?[\]{}]/;
  const hasGlobChars = srcFiles.some(f => GLOB_CHARS.test(f));

  let ok;
  if (srcFiles.length === 0) {
    log('  无相关测试文件，回退到全量 jest');
    ok = run('npx', ['jest', '--silent']);
  } else if (srcFiles.length > 80) {
    // Windows cmd.exe 命令行长度限制 ~8191 字符，80 个文件路径约 2400 字符 + jest 参数安全
    log(`  相关源文件 ${srcFiles.length} 个过多，回退到全量 jest（避免 cmd 长度限制）`);
    ok = run('npx', ['jest', '--silent']);
  } else if (hasGlobChars) {
    // 路径含 glob 特殊字符（如 (tabs)/(group)），回退全量 jest 避免 glob 解析问题
    log(`  路径含 glob 特殊字符（如 (tabs)），回退到全量 jest`);
    ok = run('npx', ['jest', '--silent']);
  } else {
    // 先用 --listTests 探测关联测试数量
    // --findRelatedTests 在关联测试为 0 时 jest 退出码为 1（"No tests found"），会误判为门禁失败
    // 典型场景：测试采用逐组件隔离策略，不 import 源文件（如 chat-page.test.tsx 不 import chat.tsx）
    const probeRes = spawnSync('npx', ['jest', '--listTests', '--findRelatedTests', ...srcFiles], {
      cwd: ROOT,
      encoding: 'utf8',
      shell: process.platform === 'win32',
    });
    const probeOutput = (probeRes.stdout || '').trim();
    const relatedTestCount = probeOutput ? probeOutput.split('\n').filter(s => s.trim()).length : 0;

    if (relatedTestCount === 0) {
      // 关联测试为 0，回退到全量 jest（避免 "No tests found" 误判门禁失败）
      log(`  --findRelatedTests 找到 0 个关联测试（测试可能不 import 源文件），回退到全量 jest`);
      ok = run('npx', ['jest', '--silent']);
    } else {
      log(`  相关源文件 ${srcFiles.length} 个，关联测试 ${relatedTestCount} 个，用 --findRelatedTests`);
      ok = run('npx', ['jest', '--findRelatedTests', ...srcFiles, '--silent']);
    }
  }

  if (ok) gatePass('闸3: Jest');
  else gateFail('闸3: Jest');
  return ok;
}

// ---------- 闸4: 文档同步 ----------
function gate4_docSync() {
  gateStart('闸4: 文档同步一致性');
  const ok = run('node', ['scripts/check-doc-sync.js']);
  if (ok) gatePass('闸4: 文档同步');
  else gateFail('闸4: 文档同步');
  return ok;
}

// ---------- 主流程 ----------
log('\n████ 四闸强制门禁启动 ████');
const t0 = Date.now();

const results = {
  gate1: gate1_tsc(),
  gate2: gate2_eslint(),
  gate3: gate3_jest(),
  gate4: gate4_docSync(),
};

const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
const allPass = results.gate1 && results.gate2 && results.gate3 && results.gate4;

log(`\n████ 四闸完成（${elapsed}s）████`);
if (allPass) {
  log('\x1b[32m✓ 四闸全绿，允许提交\x1b[0m');
  process.exit(0);
} else {
  log('\x1b[31m✗ 门禁失败，阻止提交\x1b[0m');
  log('失败闸：' +
    [
      !results.gate1 && '闸1(tsc)',
      !results.gate2 && '闸2(ESLint)',
      !results.gate3 && '闸3(Jest)',
      !results.gate4 && '闸4(文档同步)',
    ].filter(Boolean).join(' / '));
  log('\n修复后重新 git add + git commit。');
  log('紧急情况可绕过：git commit --no-verify（不推荐）');
  process.exit(1);
}
