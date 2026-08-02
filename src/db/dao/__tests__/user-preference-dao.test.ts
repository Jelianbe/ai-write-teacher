import {
  getUserOnboardingData,
  setUserOnboardingData,
  isUserOnboardingCompleted,
} from '../user-preference-dao';
import type { OnboardingData } from '@/types/profile';

const mockGetAppStateByKey = jest.fn();
const mockSetAppStateByKey = jest.fn();

jest.mock('../basic-dao', () => ({
  getAppStateByKey: (...args: unknown[]) => mockGetAppStateByKey(...args),
  setAppStateByKey: (...args: unknown[]) => mockSetAppStateByKey(...args),
}));

jest.mock('../../index', () => ({
  stringifyJson: jest.requireActual('../../index').stringifyJson,
  parseJson: jest.requireActual('../../index').parseJson,
}));

beforeEach(() => {
  jest.clearAllMocks();
});

const SAMPLE_DATA: OnboardingData = {
  proficiency: 'beginner',
  focusAreas: ['structure', 'character'],
  cognitiveStyle: 'intuitive',
  writingGoal: '写出第一个短篇',
  completedAt: 1700000000,
};

describe('user-preference-dao', () => {
  describe('getUserOnboardingData', () => {
    test('app_state 无值时返回 null', async () => {
      mockGetAppStateByKey.mockResolvedValue(null);
      const result = await getUserOnboardingData();
      expect(mockGetAppStateByKey).toHaveBeenCalledWith('user_onboarding_data');
      expect(result).toBeNull();
    });

    test('解析合法 JSON 时返回 OnboardingData', async () => {
      mockGetAppStateByKey.mockResolvedValue(JSON.stringify(SAMPLE_DATA));
      const result = await getUserOnboardingData();
      expect(result).toEqual(SAMPLE_DATA);
    });

    test('解析不合法 JSON 时 parseJson 兜底为 null', async () => {
      mockGetAppStateByKey.mockResolvedValue('{not-json');
      const result = await getUserOnboardingData();
      expect(result).toBeNull();
    });
  });

  describe('setUserOnboardingData', () => {
    test('双写：data键 + completed_v2标志', async () => {
      await setUserOnboardingData(SAMPLE_DATA);
      expect(mockSetAppStateByKey).toHaveBeenNthCalledWith(
        1,
        'user_onboarding_data',
        JSON.stringify(SAMPLE_DATA),
      );
      expect(mockSetAppStateByKey).toHaveBeenNthCalledWith(
        2,
        'onboarding_completed_v2',
        'true',
      );
      expect(mockSetAppStateByKey).toHaveBeenCalledTimes(2);
    });

    test('skipped 数据也写入 completed_v2 标志', async () => {
      const skipped: OnboardingData = {
        proficiency: 'beginner',
        focusAreas: [],
        cognitiveStyle: 'mixed',
        writingGoal: '',
        completedAt: 1700000000,
        skipped: true,
      };
      await setUserOnboardingData(skipped);
      expect(mockSetAppStateByKey).toHaveBeenCalledWith(
        'onboarding_completed_v2',
        'true',
      );
    });
  });

  describe('isUserOnboardingCompleted', () => {
    test('completed_v2 标志为 true 时返回 true', async () => {
      mockGetAppStateByKey.mockResolvedValue('true');
      expect(await isUserOnboardingCompleted()).toBe(true);
      expect(mockGetAppStateByKey).toHaveBeenCalledWith('onboarding_completed_v2');
    });

    test('标志不存在或非 true 时返回 false', async () => {
      mockGetAppStateByKey.mockResolvedValue(null);
      expect(await isUserOnboardingCompleted()).toBe(false);
    });

    test('其他值不被视为未完成', async () => {
      mockGetAppStateByKey.mockResolvedValue('pending');
      expect(await isUserOnboardingCompleted()).toBe(false);
    });
  });
});
