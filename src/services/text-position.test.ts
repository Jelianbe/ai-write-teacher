import { splitByParagraphs, filterSyndromesByPosition } from './text-position';
import type { Syndrome } from '../assets/skills/syndrome-diagnosis';

describe('splitByParagraphs', () => {
  it('should return single chunk for short text', () => {
    const text = '第一段内容。\n\n第二段内容。\n\n第三段内容。';
    const chunks = splitByParagraphs(text, 1000);
    expect(chunks).toEqual([text]);
  });

  it('should split by \n\n boundary', () => {
    const para1 = 'A'.repeat(500);
    const para2 = 'B'.repeat(500);
    const para3 = 'C'.repeat(500);
    const text = `${para1}\n\n${para2}\n\n${para3}`;
    // 每个段落 500 字符，maxChunkSize=600，无法合并两个段落（500+500+2=1002>600）
    const chunks = splitByParagraphs(text, 600);
    expect(chunks.length).toBe(3);
    expect(chunks[0]).toBe(para1);
    expect(chunks[1]).toBe(para2);
    expect(chunks[2]).toBe(para3);
  });

  it('should merge paragraphs that fit within maxChunkSize', () => {
    const para1 = 'A'.repeat(200);
    const para2 = 'B'.repeat(200);
    const para3 = 'C'.repeat(200);
    const text = `${para1}\n\n${para2}\n\n${para3}`;
    // 200+200+2=402 ≤ 600, 402+200+2=604 > 600 → 前两段合并，第三段独立
    const chunks = splitByParagraphs(text, 600);
    expect(chunks.length).toBe(2);
    expect(chunks[0]).toContain(para1);
    expect(chunks[0]).toContain(para2);
    expect(chunks[1]).toContain(para3);
  });

  it('should not break a single paragraph', () => {
    const para1 = 'A'.repeat(2000);
    const text = para1;
    const chunks = splitByParagraphs(text, 1000);
    expect(chunks).toEqual([para1]);
  });

  it('should handle empty input', () => {
    const chunks = splitByParagraphs('', 1000);
    expect(chunks).toEqual([]);
  });
});

describe('filterSyndromesByPosition', () => {
  const mockSyndromes: Syndrome[] = [
    { id: 'P003', name: '情绪标签化', position_sensitivity: 'global' },
    { id: 'P013', name: '开篇平庸症', position_sensitivity: 'beginning' },
    { id: 'P006', name: '节奏停滞', position_sensitivity: 'middle' },
    { id: 'H001', name: '无钩子开篇', position_sensitivity: 'beginning' },
  ];

  it('should return all syndromes for global position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'global');
    expect(result).toHaveLength(4);
  });

  it('should return global + beginning syndromes for beginning position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'beginning');
    expect(result.map(s => s.id)).toEqual(['P003', 'P013', 'H001']);
  });

  it('should return global + middle syndromes for middle position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'middle');
    expect(result.map(s => s.id)).toEqual(['P003', 'P006']);
  });

  it('should return global syndromes for end position', () => {
    const result = filterSyndromesByPosition(mockSyndromes, 'end');
    expect(result.map(s => s.id)).toEqual(['P003']);
  });
});
