import { describe, it, expect } from '@jest/globals';
import { generatePathCode, buildMentionPath } from '../mention-parser';

describe('mention-parser 路径生成', () => {
  describe('generatePathCode', () => {
    it('should generate work path code', () => {
      expect(generatePathCode('W', 0)).toBe('W001');
      expect(generatePathCode('W', 1)).toBe('W002');
      expect(generatePathCode('W', 99)).toBe('W100');
    });

    it('should generate chapter path code', () => {
      expect(generatePathCode('C', 0)).toBe('C001');
      expect(generatePathCode('C', 2)).toBe('C003');
    });

    it('should generate file path code', () => {
      expect(generatePathCode('F', 0)).toBe('F001');
      expect(generatePathCode('F', 1)).toBe('F002');
    });
  });

  describe('buildMentionPath', () => {
    it('should build work-only mention path', () => {
      expect(buildMentionPath(0)).toBe('@W001');
      expect(buildMentionPath(2)).toBe('@W003');
    });

    it('should build chapter mention path', () => {
      expect(buildMentionPath(0, 'chapter', 2)).toBe('@W001/C003');
      expect(buildMentionPath(1, 'chapter', 0)).toBe('@W002/C001');
    });

    it('should build file mention path', () => {
      expect(buildMentionPath(0, 'file', 1)).toBe('@W001/F002');
      expect(buildMentionPath(2, 'file', 5)).toBe('@W003/F006');
    });
  });
});
