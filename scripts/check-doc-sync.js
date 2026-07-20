#!/usr/bin/env node
/**
 * 文档同步一致性检查（闸 4）
 *
 * 检查关键文件之间的字段/版本/ID 是否一致：
 * 1. schema.ts 表数 vs PRD 标称
 * 2. AGENTS.md 技术栈 vs package.json 实际版本
 * 3. types/db.ts 字段 vs schema.ts + migrations.ts 字段
 * 4. skill-ids.ts 症候 ID vs syndrome-diagnosis.ts 症候 ID
 *
 * 用法：node scripts/check-doc-sync.js
 * 退出码：0 通过，1 失败
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const warnings = [];

function readFile(relPath) {
  const absPath = path.join(ROOT, relPath);
  if (!fs.existsSync(absPath)) return null;
  return fs.readFileSync(absPath, 'utf8');
}

// ---------- 规则 1: schema.ts 表数 vs PRD 标称 ----------
function checkSchemaTableCount() {
  const schema = readFile('src/db/schema.ts');
  const migrations = readFile('src/db/migrations.ts');
  const prd = readFile('PRD-V2.1-数据模型规格.md');
  if (!schema || !prd) return;

  // schema.ts 中的 CREATE TABLE 数
  const schemaTables = (schema.match(/CREATE TABLE IF NOT EXISTS (\w+)/g) || [])
    .map(m => m.match(/(\w+)$/)[1]);

  // migrations.ts 中追加的 CREATE TABLE
  const migrationTables = (migrations.match(/CREATE TABLE IF NOT EXISTS (\w+)/g) || [])
    .map(m => m.match(/(\w+)$/)[1]);

  const allTables = [...new Set([...schemaTables, ...migrationTables])];

  // PRD 中标称的表数
  const prdMatch = prd.match(/(\d+)\s*张表/);
  if (prdMatch) {
    const prdCount = parseInt(prdMatch[1]);
    if (prdCount !== allTables.length) {
      errors.push(
        `表数不一致：schema.ts+migrations.ts 实际 ${allTables.length} 张表（${allTables.join(', ')}），PRD 标称 ${prdCount} 张表`
      );
    }
  }

  // schema.ts 文件头注释中的表数
  const schemaHeaderMatch = schema.match(/(\d+)\s*张表/);
  if (schemaHeaderMatch) {
    const headerCount = parseInt(schemaHeaderMatch[1]);
    if (headerCount !== schemaTables.length) {
      errors.push(
        `schema.ts 文件头注释标称 ${headerCount} 张表，实际定义 ${schemaTables.length} 张（不含 migrations）`
      );
    }
  }
}

// ---------- 规则 2: AGENTS.md 技术栈 vs package.json ----------
function checkTechStack() {
  const agents = readFile('AGENTS.md');
  const pkgPath = path.join(ROOT, 'package.json');
  if (!agents || !fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  // 统一比较 major.minor（patch 差异允许），避免 "0.86" vs "^0.86.0" 误报
  const checks = [
    { name: 'Expo', docPattern: /Expo\s+SDK\s+(\d+)/i, pkgKey: 'dependencies.expo', segs: 1 },
    { name: 'React Native', docPattern: /React Native\s+(\d+\.\d+)/i, pkgKey: 'dependencies.react-native', segs: 2 },
    { name: 'React', docPattern: /React\s+(\d+)/i, pkgKey: 'dependencies.react', segs: 1 },
    { name: 'TypeScript', docPattern: /TypeScript\s+~?(\d+\.\d+)/i, pkgKey: 'devDependencies.typescript', segs: 2 },
  ];

  for (const c of checks) {
    const docMatch = agents.match(c.docPattern);
    if (!docMatch) continue;
    const docVersion = docMatch[1];
    const pkgVersion = c.pkgKey.split('.').reduce((o, k) => o?.[k], pkg);
    if (!pkgVersion) continue;
    const docSegs = docVersion.split('.');
    const pkgSegs = pkgVersion.replace(/[\^~]/, '').split('.');
    // 比较前 c.segs 段
    let mismatch = false;
    for (let i = 0; i < c.segs; i++) {
      if (docSegs[i] !== pkgSegs[i]) { mismatch = true; break; }
    }
    if (mismatch) {
      errors.push(
        `${c.name} 版本不一致：AGENTS.md 要求 ${docVersion}，package.json 实际 ${pkgVersion}`
      );
    }
  }
}

// ---------- 规则 3: types/db.ts 字段 vs schema.ts + migrations.ts 字段 ----------
function checkTypeSchemaSync() {
  const types = readFile('src/types/db.ts');
  const schema = readFile('src/db/schema.ts');
  const migrations = readFile('src/db/migrations.ts');
  if (!types || !schema) return;

  // 提取 schema.ts 中某表的所有字段（用括号深度匹配，正确处理 CHECK 子句）
  function getSchemaFields(tableName) {
    const startMarker = `CREATE TABLE IF NOT EXISTS ${tableName}`;
    const startIdx = schema.indexOf(startMarker);
    if (startIdx === -1) return [];
    const openParenIdx = schema.indexOf('(', startIdx);
    if (openParenIdx === -1) return [];
    // 用括号深度找到匹配的右括号
    let depth = 0;
    let endIdx = -1;
    for (let i = openParenIdx; i < schema.length; i++) {
      if (schema[i] === '(') depth++;
      else if (schema[i] === ')') {
        depth--;
        if (depth === 0) { endIdx = i; break; }
      }
    }
    if (endIdx === -1) return [];
    const body = schema.slice(openParenIdx + 1, endIdx);
    // 按行分割，每行取第一个 word（字段名）
    return body
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('--'))
      .filter(l => !l.toUpperCase().startsWith('UNIQUE') && !l.toUpperCase().startsWith('PRIMARY') && !l.toUpperCase().startsWith('FOREIGN') && !l.toUpperCase().startsWith('CHECK'))
      .map(l => l.match(/^(\w+)/)?.[1])
      .filter(Boolean);
  }

  // 提取 migrations.ts 中对某表的 ALTER ADD COLUMN
  function getMigrationFields(tableName) {
    const re = new RegExp(`ALTER TABLE ${tableName} ADD COLUMN (\\w+)`, 'g');
    const fields = [];
    let m;
    while ((m = re.exec(migrations)) !== null) {
      fields.push(m[1]);
    }
    return fields;
  }

  // 提取 types/db.ts 中某 interface 的字段
  function getInterfaceFields(ifaceName) {
    const re = new RegExp(`interface ${ifaceName}\\s*\\{([^}]+)\\}`, 's');
    const m = types.match(re);
    if (!m) return [];
    return m[1]
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !l.startsWith('//') && !l.startsWith('/**'))
      .map(l => l.match(/^(\w+)\??:/)?.[1])
      .filter(Boolean);
  }

  // 检查映射
  const checks = [
    { table: 'manuscripts', iface: 'Manuscript' },
    { table: 'chapters', iface: 'Chapter' },
    { table: 'sessions', iface: 'SessionRow' },
    { table: 'messages', iface: 'Message' },
    { table: 'active_problem', iface: 'ActiveProblem' },
    { table: 'student_model', iface: 'StudentModelRow' },
    { table: 'session_reference', iface: 'SessionReference' },
  ];

  // 运行时字段白名单：types 里有但 schema 里没有，因为是客户端运行时状态（不入库）
  const runtimeFieldWhitelist = {
    Message: ['status'], // 消息发送状态（sent/failed），仅客户端 UI 状态
  };

  for (const c of checks) {
    const schemaFields = getSchemaFields(c.table);
    const migrationFields = getMigrationFields(c.table);
    const allDbFields = [...new Set([...schemaFields, ...migrationFields])];
    const typeFields = getInterfaceFields(c.iface);

    const whitelist = runtimeFieldWhitelist[c.iface] || [];
    // types 里有但 schema+migrations 里没有的字段（排除白名单）
    const missingInDb = typeFields.filter(f => !allDbFields.includes(f) && !whitelist.includes(f));
    if (missingInDb.length > 0) {
      errors.push(
        `types/db.ts ${c.iface} 有字段 [${missingInDb.join(', ')}] 在 schema.ts/migrations.ts 的 ${c.table} 表中不存在`
      );
    }

    // schema+migrations 里有但 types 里没有的字段（warning，可能是 JSON 字段或不需要暴露）
    const missingInType = allDbFields.filter(f => !typeFields.includes(f));
    if (missingInType.length > 0) {
      // 这些是 warning 不是 error（某些字段如 id 可能在类型里用别的方式表达）
      // 暂不报，避免误报
    }
  }
}

// ---------- 规则 4: skill-ids.ts 症候 ID vs syndrome-diagnosis.ts 症候 ID ----------
function checkSyndromeIds() {
  const skillIds = readFile('src/config/skill-ids.ts');
  const syndrome = readFile('src/assets/skills/syndrome-diagnosis.ts');
  if (!skillIds || !syndrome) return;

  // 从 skill-ids.ts 提取 SYNDROME_NAME_MAP 中的 ID
  const skillIdsMatch = skillIds.match(/SYNDROME_NAME_MAP[^{]*\{([^}]+)\}/s);
  if (!skillIdsMatch) return;
  const idsInConfig = [...skillIdsMatch[1].matchAll(/['"]?(P\d{3})['"]?\s*:/g)].map(m => m[1]);

  // 从 syndrome-diagnosis.ts 提取所有 P\d{3} ID
  const idsInSyndrome = [...new Set([...syndrome.matchAll(/\b(P\d{3})\b/g)].map(m => m[1]))];

  const onlyInConfig = idsInConfig.filter(id => !idsInSyndrome.includes(id));
  const onlyInSyndrome = idsInSyndrome.filter(id => !idsInConfig.includes(id));

  if (onlyInConfig.length > 0) {
    errors.push(
      `skill-ids.ts SYNDROME_NAME_MAP 有 ID [${onlyInConfig.join(', ')}] 在 syndrome-diagnosis.ts 中未出现`
    );
  }
  if (onlyInSyndrome.length > 0) {
    warnings.push(
      `syndrome-diagnosis.ts 出现 ID [${onlyInSyndrome.join(', ')}] 不在 skill-ids.ts SYNDROME_NAME_MAP 中（可能已合并/废弃）`
    );
  }
}

// ---------- 规则 5: package.json 不应有重复 script 定义 ----------
function checkNoDuplicateScripts() {
  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) return;
  const pkgRaw = fs.readFileSync(pkgPath, 'utf8');
  const pkg = JSON.parse(pkgRaw);
  // JSON 解析后重复 key 会自动保留最后一个，无法直接检测
  // 改为正则检测原始文本中是否有重复 key
  const scriptKeys = [];
  const re = /"([^"]+)"\s*:\s*"/g;
  const scriptsSection = pkgRaw.match(/"scripts"\s*:\s*\{([^}]+)\}/s);
  if (scriptsSection) {
    let m;
    while ((m = re.exec(scriptsSection[1])) !== null) {
      scriptKeys.push(m[1]);
    }
    const dupes = scriptKeys.filter((k, i) => scriptKeys.indexOf(k) !== i);
    if (dupes.length > 0) {
      errors.push(
        `package.json scripts 中有重复定义：${[...new Set(dupes)].join(', ')}`
      );
    }
  }
}

// ---------- 执行所有检查 ----------
checkSchemaTableCount();
checkTechStack();
checkTypeSchemaSync();
checkSyndromeIds();
checkNoDuplicateScripts();

// ---------- 输出结果 ----------
if (warnings.length > 0) {
  console.log('⚠️  警告（不阻塞提交）:');
  warnings.forEach(w => console.log(`  - ${w}`));
  console.log('');
}

if (errors.length > 0) {
  console.error('❌ 文档同步检查失败:');
  errors.forEach(e => console.error(`  - ${e}`));
  console.log('');
  console.log('修复指南：');
  console.log('  1. 若是表数不一致：更新 PRD-V2.1-数据模型规格.md 的表数标称');
  console.log('  2. 若是版本不一致：更新 AGENTS.md 技术栈段或升级 package.json 依赖');
  console.log('  3. 若是字段不一致：在 schema.ts 补字段，或在 types/db.ts 删除多余字段');
  console.log('  4. 若是 ID 不一致：在 skill-ids.ts 或 syndrome-diagnosis.ts 补齐 ID');
  console.log('  5. 若是 script 重复：删除 package.json 中重复的 script key');
  process.exit(1);
} else {
  console.log('✅ 文档同步检查通过');
  process.exit(0);
}
