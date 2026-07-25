import {
  getStudentModel,
  createStudentModel,
  updateAttitudePreference,
  appendTeachingHistory,
  getTeachingHistory,
  updateOnboardingData,
  getOnboardingData,
} from '../student-model-dao';

const mockDb = {
  runAsync: jest.fn().mockResolvedValue({ changes: 1 }),
  getAllAsync: jest.fn().mockResolvedValue([]),
  getFirstAsync: jest.fn().mockResolvedValue(null),
  withTransactionAsync: jest.fn(async (fn: () => Promise<void>) => {
    await fn();
  }),
  execAsync: jest.fn().mockResolvedValue(undefined),
};

jest.mock('../../index', () => ({
  getDb: jest.fn(async () => mockDb),
  uuid: jest.fn(() => 'mock-uuid-sm'),
  nowSec: jest.fn(() => 1700000000),
  stringifyJson: jest.requireActual('../../index').stringifyJson,
  parseJson: jest.requireActual('../../index').parseJson,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('student-model-dao', () => {
  describe('getStudentModel', () => {
    test('返回学员模型', async () => {
      const model = {
        id: 'sm-1',
        session_id: 's1',
        attitude_preference: 'exploratory' as const,
        teaching_history: '[]',
        onboarding_data: null,
        created_at: 1700000000,
        updated_at: 1700000000,
      };
      mockDb.getFirstAsync.mockResolvedValueOnce(model);

      const result = await getStudentModel('s1');

      expect(result).toEqual(model);
    });

    test('不存在时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getStudentModel('s1');

      expect(result).toBeNull();
    });
  });

  describe('createStudentModel', () => {
    test('创建学员模型并返回 ID', async () => {
      const id = await createStudentModel('s1');

      expect(id).toBe('mock-uuid-sm');
      // NULL 和 '[]' 是 SQL 字面量，不在绑定参数中
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO student_model'),
        ['mock-uuid-sm', 's1', 1700000000, 1700000000],
      );
    });
  });

  describe('updateAttitudePreference', () => {
    test('更新态度偏好', async () => {
      await updateAttitudePreference('s1', 'doubao');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE student_model SET attitude_preference'),
        ['doubao', 1700000000, 's1'],
      );
    });
  });

  describe('appendTeachingHistory', () => {
    test('首次追加：从空数组开始', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        teaching_history: '[]',
      });

      await appendTeachingHistory('s1', {
        type: 'diagnosis',
        syndromes: ['P001'],
        maxSeverity: 'L2',
        timestamp: 1700000000,
        sessionId: 's1',
      });

      // runAsync(sql, [stringifyJson(history), nowSec(), sessionId])
      const updateCall = mockDb.runAsync.mock.calls[0];
      const historyStr = updateCall[1][0] as string;
      const history = JSON.parse(historyStr);
      expect(history).toHaveLength(1);
      expect(history[0].type).toBe('diagnosis');
    });

    test('追加到已有历史', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        teaching_history: JSON.stringify([
          { type: 'diagnosis', syndromes: ['P001'], maxSeverity: 'L1', timestamp: 1699999990, sessionId: 's1' },
        ]),
      });

      await appendTeachingHistory('s1', {
        type: 'confirmation',
        syndromes: ['P002'],
        syndromeName: 'Test',
        action: 'confirmed',
        timestamp: 1700000000,
        sessionId: 's1',
      });

      const updateCall = mockDb.runAsync.mock.calls[0];
      const history = JSON.parse(updateCall[1][0] as string);
      expect(history).toHaveLength(2);
      expect(history[1].type).toBe('confirmation');
    });

    test('teaching_history 不存在时兜底空数组', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      await appendTeachingHistory('s1', {
        type: 'confirmation',
        syndromes: ['P003'],
        syndromeName: 'Test',
        action: 'disputed',
        timestamp: 1700000000,
        sessionId: 's1',
      });

      const updateCall = mockDb.runAsync.mock.calls[0];
      const history = JSON.parse(updateCall[1][0] as string);
      expect(history).toHaveLength(1);
    });
  });

  describe('getTeachingHistory', () => {
    test('解析历史记录', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce({
        teaching_history: JSON.stringify([
          { type: 'diagnosis', syndromes: ['P001'], maxSeverity: 'L2', timestamp: 1700000000, sessionId: 's1' },
        ]),
      });

      const result = await getTeachingHistory('s1');

      expect(result).toHaveLength(1);
      expect(result[0].type).toBe('diagnosis');
    });

    test('无历史时返回空数组', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getTeachingHistory('s1');

      expect(result).toEqual([]);
    });
  });

  describe('updateOnboardingData', () => {
    test('更新入门数据', async () => {
      const data = {
        proficiency: 'beginner' as const,
        focusAreas: ['composition'],
        cognitiveStyle: 'analytical' as const,
        writingGoal: 'improve composition',
        completedAt: 1700000000,
      };

      await updateOnboardingData('s1', data);

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE student_model SET onboarding_data'),
        [JSON.stringify(data), 1700000000, 's1'],
      );
    });

    test('BUG-1 回归：student_model 行不存在时仍能写入数据', async () => {
      // 模拟 getStudentModel 返回 null（行不存在）
      (mockDb.getFirstAsync as jest.Mock).mockResolvedValueOnce(null);
      // createStudentModel 返回新 id
      const data = {
        proficiency: 'beginner' as const,
        focusAreas: ['composition'],
        cognitiveStyle: 'analytical' as const,
        writingGoal: 'improve',
        completedAt: 1700000000,
      };
      await updateOnboardingData('s1', data);
      // 验证调用了 INSERT（createStudentModel）和 UPDATE 两次写操作
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO student_model'),
        expect.any(Array),
      );
      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE student_model SET onboarding_data'),
        [JSON.stringify(data), expect.any(Number), 's1'],
      );
    });

    test('BUG-2 回归：跳过哨兵数据能正常写入和读取', async () => {
      const skippedData = {
        proficiency: 'beginner' as const,
        focusAreas: [],
        cognitiveStyle: 'mixed' as const,
        writingGoal: '',
        completedAt: 1700000000,
        skipped: true,
      };
      await updateOnboardingData('s1', skippedData);
      // 模拟读取返回
      (mockDb.getFirstAsync as jest.Mock).mockResolvedValueOnce({
        onboarding_data: JSON.stringify(skippedData),
      });
      const result = await getOnboardingData('s1');
      expect(result?.skipped).toBe(true);
    });
  });

  describe('getOnboardingData', () => {
    test('返回入门数据', async () => {
      const data = { experience: 'beginner', goals: ['write better'] };
      mockDb.getFirstAsync.mockResolvedValueOnce({
        onboarding_data: JSON.stringify(data),
      });

      const result = await getOnboardingData('s1');

      expect(result).toEqual(data);
    });

    test('无数据时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getOnboardingData('s1');

      expect(result).toBeNull();
    });
  });
});
