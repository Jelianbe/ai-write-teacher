import { classifyTrend } from '../evaluation-service';
import type { DiagnosisRow } from '../../types/db';

// --------------- classifyTrend ---------------

describe('classifyTrend', () => {
  const emptyDiagnoses: DiagnosisRow[] = [];

  test('passRate >= 0.7 → improving', () => {
    expect(classifyTrend(0.7, emptyDiagnoses)).toBe('improving');
    expect(classifyTrend(0.85, emptyDiagnoses)).toBe('improving');
    expect(classifyTrend(1.0, emptyDiagnoses)).toBe('improving');
  });

  test('passRate < 0.4 → worsening', () => {
    expect(classifyTrend(0.39, emptyDiagnoses)).toBe('worsening');
    expect(classifyTrend(0.1, emptyDiagnoses)).toBe('worsening');
    expect(classifyTrend(0, emptyDiagnoses)).toBe('worsening');
  });

  test('0.4 <= passRate < 0.7 + 不足 2 条诊断 → stable', () => {
    expect(classifyTrend(0.5, [{ id: 'd1', session_id: 's1', syndromes: '[]', timestamp: 1 } as DiagnosisRow])).toBe('stable');
  });

  test('中等 passRate + 严重度下降 → improving', () => {
    const diagnoses: DiagnosisRow[] = [
      {
        id: 'd1', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L3' }]),
        timestamp: 1,
      } as DiagnosisRow,
      {
        id: 'd2', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L1' }]),
        timestamp: 2,
      } as DiagnosisRow,
    ];
    // prev=3, curr=1 → curr < prev → improving
    expect(classifyTrend(0.5, diagnoses)).toBe('improving');
  });

  test('中等 passRate + 严重度上升 → worsening', () => {
    const diagnoses: DiagnosisRow[] = [
      {
        id: 'd1', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L1' }]),
        timestamp: 1,
      } as DiagnosisRow,
      {
        id: 'd2', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L3' }]),
        timestamp: 2,
      } as DiagnosisRow,
    ];
    expect(classifyTrend(0.5, diagnoses)).toBe('worsening');
  });

  test('中等 passRate + 严重度不变 → stable', () => {
    const diagnoses: DiagnosisRow[] = [
      {
        id: 'd1', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L2' }]),
        timestamp: 1,
      } as DiagnosisRow,
      {
        id: 'd2', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L2' }]),
        timestamp: 2,
      } as DiagnosisRow,
    ];
    expect(classifyTrend(0.5, diagnoses)).toBe('stable');
  });

  test('中等 passRate + 严重度不变（默认 2）+ 多症候 → stable', () => {
    const diagnoses: DiagnosisRow[] = [
      {
        id: 'd1', session_id: 's1',
        syndromes: JSON.stringify([
          { severity: 'L2', syndrome_id: 'P001', name: 'A' },
          { severity: 'L2', syndrome_id: 'P002', name: 'B' },
        ]),
        timestamp: 1,
      } as DiagnosisRow,
      {
        id: 'd2', session_id: 's1',
        syndromes: JSON.stringify([
          { severity: 'L2', syndrome_id: 'P001', name: 'A' },
          { severity: 'L2', syndrome_id: 'P002', name: 'B' },
        ]),
        timestamp: 2,
      } as DiagnosisRow,
    ];
    expect(classifyTrend(0.55, diagnoses)).toBe('stable');
  });

  // --------------- 边界: 多轮诊断 ---------------
  test('3 轮诊断使用最后两轮判断严重度变化', () => {
    const diagnoses: DiagnosisRow[] = [
      {
        id: 'd1', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L3' }]),
        timestamp: 1,
      } as DiagnosisRow,
      {
        id: 'd2', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L2' }]),
        timestamp: 2,
      } as DiagnosisRow,
      {
        id: 'd3', session_id: 's1',
        syndromes: JSON.stringify([{ severity: 'L1' }]),
        timestamp: 3,
      } as DiagnosisRow,
    ];
    // 切片: slice(-2,-1) = [d2(L2)], slice(-1) = [d3(L1)]
    // prev=2, curr=1 → improving
    expect(classifyTrend(0.5, diagnoses)).toBe('improving');
  });

  // --------------- 边界: 空 syndromes JSON ---------------
  test('空 syndromes 使用默认值 → stable', () => {
    const diagnoses: DiagnosisRow[] = [
      { id: 'd1', session_id: 's1', syndromes: '[]', timestamp: 1 } as DiagnosisRow,
      { id: 'd2', session_id: 's1', syndromes: '[]', timestamp: 2 } as DiagnosisRow,
    ];
    // 空 → 都默认 2 → stable
    expect(classifyTrend(0.5, diagnoses)).toBe('stable');
  });

  // --------------- 边界: 无效 JSON ---------------
  test('无效 JSON 使用默认值', () => {
    const diagnoses: DiagnosisRow[] = [
      { id: 'd1', session_id: 's1', syndromes: 'invalid{json', timestamp: 1 } as DiagnosisRow,
      { id: 'd2', session_id: 's1', syndromes: 'also{bad', timestamp: 2 } as DiagnosisRow,
    ];
    expect(classifyTrend(0.5, diagnoses)).toBe('stable');
  });
});
