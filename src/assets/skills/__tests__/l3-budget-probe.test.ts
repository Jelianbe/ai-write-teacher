/* eslint-disable */
import { SYNDROME_ENTRIES } from '../syndrome-diagnosis';
import { getTechniquesBySyndrome } from '../technique-library';
import { TRAINING_ENTRIES, TRAINING_INDEX_CONTENT } from '../training-templates-v2';

describe('L3 budget probe', () => {
  it('measures single syndrome size', () => {
    const ids = Object.keys(SYNDROME_ENTRIES);
    console.log('Total syndromes:', ids.length);

    const sizes = ids.map(id => ({ id, len: SYNDROME_ENTRIES[id].length }));
    sizes.sort((a, b) => b.len - a.len);

    console.log('Per-syndrome length (desc):');
    for (const s of sizes) {
      console.log(`  ${s.id}: ${s.len} chars (~${Math.round(s.len * 0.5)} tokens est)`);
    }

    const totalLen = sizes.reduce((sum, s) => sum + s.len, 0);
    console.log(`Total: ${totalLen} chars (~${Math.round(totalLen * 0.5)} tokens)`);

    // 累积曲线：N 个症候时总长度
    console.log('\nCumulative (sorted by current order):');
    let acc = 0;
    for (let i = 0; i < sizes.length; i++) {
      acc += sizes[i].len;
      console.log(`  top-${i + 1}: ${acc} chars (~${Math.round(acc * 0.5)} tokens)`);
    }

    // 模拟预算截断
    for (const budget of [3000, 4000, 5000, 6000, 8000]) {
      let used = 0;
      let count = 0;
      for (const s of sizes) {
        if (used + s.len > budget && count > 0) break;
        used += s.len;
        count++;
      }
      console.log(`Budget ${budget} chars: includes ${count}/${sizes.length} syndromes (used ${used} chars)`);
    }
  });

  it('measures technique size for full L3', () => {
    const allIds = Object.keys(SYNDROME_ENTRIES);
    const techniques = getTechniquesBySyndrome(allIds.slice(0, 5));
    console.log(`Techniques for 5 syndromes: ${techniques.length} chars`);
    console.log(`Techniques for 5 syndromes: ${techniques.substring(0, 200)}...`);
  });

  it('measures training knowledge L3 (index vs full)', () => {
    const trainingIds = Object.keys(TRAINING_ENTRIES);
    console.log('Total training syndromes:', trainingIds.length);

    // L2 索引体积（常驻）
    console.log(`L2 INDEX: ${TRAINING_INDEX_CONTENT.length} chars (~${Math.round(TRAINING_INDEX_CONTENT.length * 0.5)} tokens)`);

    // 单条完整知识体积（L3 按焦点注入 1-2 条）
    const sizes = trainingIds.map(id => ({ id, len: TRAINING_ENTRIES[id].length }));
    sizes.sort((a, b) => b.len - a.len);
    console.log('Per-training-entry length (desc):');
    for (const s of sizes) {
      console.log(`  ${s.id}: ${s.len} chars (~${Math.round(s.len * 0.5)} tokens)`);
    }

    const fullTotal = sizes.reduce((sum, s) => sum + s.len, 0);
    console.log(`Full 19 entries: ${fullTotal} chars (~${Math.round(fullTotal * 0.5)} tokens)`);
    console.log(
      `Savings when using index + 1 focus entry: ~${Math.round((fullTotal - TRAINING_INDEX_CONTENT.length - sizes[0].len) * 0.5)} tokens/轮`,
    );
  });
});
