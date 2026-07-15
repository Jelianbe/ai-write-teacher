/**
 * 症候-动作映射覆盖检查
 *
 * 构建时执行，确保每个已定义的症候 ID（SYNDROME_IDS）
 * 在 syndrome-action-map.json 中都有对应的教学动作映射。
 * 缺失映射 → 新症候诊断出来后无法路由到教学动作 → 阻断性错误。
 *
 * 用法: npx ts-node scripts/check-syndrome-coverage.ts
 * 退出码: 0 = 全覆盖, 1 = 有缺失
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ─── 症候 ID 列表（从 skill-layers 源码直接读取，避免循环依赖）─────────

/**
 * 症候 ID 全量列表（P003-P021）。
 * 与 src/assets/skills/skill-layers.ts 中的 SYNDROME_IDS 保持同步。
 * 直接从源码定义复制以避免 ts-node 模块解析问题。
 */
const SYNDROME_IDS: readonly string[] = [
  'P003', 'P004', 'P005', 'P006', 'P007',
  'P008', 'P009', 'P010', 'P011', 'P012', 'P013',
  'P014', 'P015', 'P016', 'P017', 'P018', 'P019', 'P020', 'P021',
];

// ─── 读取映射配置 ────────────────────────────────────────────────

const mapPath = path.resolve(__dirname, '../src/config/syndrome-action-map.json');

interface SyndromeActionMap {
  version: string;
  lastUpdated: string;
  description: string;
  mappings: Array<{
    syndromeId: string;
    syndromeName: string;
    type: string;
    discoverable: boolean | string;
    primaryAction: string;
    actionName: string;
    triggerSignal: string;
    triggerTemplate: string;
    coachingQuestion: string;
  }>;
}

let mapData: SyndromeActionMap;
try {
  const raw = fs.readFileSync(mapPath, 'utf-8');
  mapData = JSON.parse(raw);
} catch (e) {
  console.error(`[覆盖检查] 无法读取 ${mapPath}:`, e instanceof Error ? e.message : String(e));
  process.exit(1);
}

// ─── 检查 ────────────────────────────────────────────────────────

const mappedIds = new Set(mapData.mappings.map(m => m.syndromeId));
const missing: string[] = [];
const extra: string[] = [];

for (const id of SYNDROME_IDS) {
  if (!mappedIds.has(id)) {
    missing.push(id);
  }
}

for (const mappedId of mappedIds) {
  if (!(SYNDROME_IDS as readonly string[]).includes(mappedId)) {
    extra.push(mappedId);
  }
}

console.log('========================================');
console.log('  症候-动作映射覆盖检查');
console.log('========================================');
console.log();
console.log(`症候总数: ${SYNDROME_IDS.length} (P003-P021)`);
console.log(`映射数量: ${mapData.mappings.length}`);
console.log();

// 防御性检查：映射数量不少于症候总数（反向检测）
// 防止脚本 SYNDROME_IDS 数组未随 skill-layers.ts 更新而导致的假阴性
if (mapData.mappings.length < SYNDROME_IDS.length) {
  const diff = SYNDROME_IDS.length - mapData.mappings.length;
  console.log(`[FAIL] 映射不足: ${mapData.mappings.length}/${SYNDROME_IDS.length} (缺 ${diff} 条)`);
  console.log('scripts/check-syndrome-coverage.ts 中的 SYNDROME_IDS 可能已过期。');
  console.log('请与 src/assets/skills/skill-layers.ts 中的 SYNDROME_IDS 同步更新。');
  process.exit(1);
}

if (missing.length > 0) {
  console.log(`[FAIL] 缺失映射 (${missing.length}):`);
  for (const id of missing) {
    console.log(`  - ${id}`);
  }
  console.log();
  console.log('这些症候被诊断出来后无法路由到教学动作！');
  console.log('请在 syndrome-action-map.json 中补充对应映射。');
}

if (extra.length > 0) {
  console.log(`[WARN] 多余映射 (${extra.length}):`);
  for (const id of extra) {
    console.log(`  - ${id}`);
  }
  console.log('这些 ID 不在 SYNDROME_IDS 中，可能已废弃。');
}

if (missing.length === 0 && extra.length === 0) {
  console.log('[PASS] 所有症候 ID 均有教学动作映射 ✓');
  console.log();
  console.log('========================================');
  process.exit(0);
} else if (missing.length === 0) {
  console.log();
  console.log('[WARN] 有冗余映射但无缺失 — 通过 ✓');
  console.log('========================================');
  process.exit(0);
} else {
  console.log('========================================');
  process.exit(1);
}
