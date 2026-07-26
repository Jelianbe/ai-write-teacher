import {
  getTeachingState,
  updatePhase,
  updateAttitude,
  updateSubphase,
  updateBeginnerLevel,
  persistAttitudeTx,
} from '../teaching-state-dao';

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
  uuid: jest.fn(() => 'mock-uuid-001'),
  nowSec: jest.fn(() => 1700000000),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

describe('teaching-state-dao', () => {
  describe('getTeachingState', () => {
    test('返回教学状态', async () => {
      const state = {
        id: 'ts-1',
        session_id: 's1',
        current_phase: 'P0_ENGAGE',
        attitude_level: null,
        current_subphase: null,
        updated_at: 1700000000,
      };
      mockDb.getFirstAsync.mockResolvedValueOnce(state);

      const result = await getTeachingState('s1');

      expect(result).toEqual(state);
      expect(mockDb.getFirstAsync).toHaveBeenCalledWith(
        expect.stringContaining('teaching_state'),
        ['s1'],
      );
    });

    test('不存在时返回 null', async () => {
      mockDb.getFirstAsync.mockResolvedValueOnce(null);

      const result = await getTeachingState('s1');

      expect(result).toBeNull();
    });
  });

  describe('updatePhase', () => {
    test('更新阶段', async () => {
      await updatePhase('s1', 'P1_WORLD');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE teaching_state SET current_phase'),
        ['P1_WORLD', 1700000000, 's1'],
      );
    });
  });

  describe('updateAttitude', () => {
    test('更新态度等级', async () => {
      await updateAttitude('s1', 'yuesheng');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE teaching_state SET attitude_level'),
        ['yuesheng', 1700000000, 's1'],
      );
    });
  });

  describe('updateSubphase', () => {
    test('更新子阶段', async () => {
      await updateSubphase('s1', 'DIAGNOSIS');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE teaching_state SET current_subphase'),
        ['DIAGNOSIS', 1700000000, 's1'],
      );
    });

    test('子阶段可设为 null', async () => {
      await updateSubphase('s1', null);

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('current_subphase = ?'),
        [null, 1700000000, 's1'],
      );
    });
  });

  describe('updateBeginnerLevel', () => {
    test('更新零基础教学路径阶段为 N0_ENGAGE', async () => {
      await updateBeginnerLevel('s1', 'N0_ENGAGE');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE teaching_state SET beginner_level'),
        ['N0_ENGAGE', 1700000000, 's1'],
      );
    });

    test('更新零基础教学路径阶段为 N4_INDEPENDENT', async () => {
      await updateBeginnerLevel('s1', 'N4_INDEPENDENT');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE teaching_state SET beginner_level'),
        ['N4_INDEPENDENT', 1700000000, 's1'],
      );
    });

    test('UPDATE 语句同时刷新 updated_at', async () => {
      await updateBeginnerLevel('s1', 'N2_SCENE');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('updated_at = ?'),
        ['N2_SCENE', 1700000000, 's1'],
      );
    });

    test('WHERE 子句按 session_id 过滤', async () => {
      await updateBeginnerLevel('session-xyz', 'N1_ELEMENTS');

      expect(mockDb.runAsync).toHaveBeenCalledWith(
        expect.stringContaining('WHERE session_id = ?'),
        ['N1_ELEMENTS', 1700000000, 'session-xyz'],
      );
    });
  });

  describe('persistAttitudeTx', () => {
    test('事务中同时更新 teaching_state 和 student_model', async () => {
      await persistAttitudeTx('s1', 'doubao');

      // 确认 withTransactionAsync 被调用
      expect(mockDb.withTransactionAsync).toHaveBeenCalled();

      // 在事务回调中应调用 3 次 runAsync
      expect(mockDb.runAsync).toHaveBeenCalledTimes(3);

      // 第 1 次：更新 teaching_state
      expect(mockDb.runAsync).toHaveBeenNthCalledWith(
        1,
        expect.stringContaining('UPDATE teaching_state SET attitude_level'),
        ['doubao', 1700000000, 's1'],
      );

      // 第 2 次：INSERT OR 不存在的 student_model
      expect(mockDb.runAsync).toHaveBeenNthCalledWith(
        2,
        expect.stringContaining('INSERT INTO student_model'),
        expect.any(Array),
      );

      // 第 3 次：更新 student_model
      expect(mockDb.runAsync).toHaveBeenNthCalledWith(
        3,
        expect.stringContaining('UPDATE student_model SET attitude_preference'),
        ['doubao', 1700000000, 's1'],
      );
    });
  });
});
