import { submitOnboarding, mapProficiencyToBeginnerLevel } from '../onboarding-flow';
import type { OnboardingData } from '@/types/profile';

// Mock 三个下游 DAO
const mockUpdateOnboardingData = jest.fn().mockResolvedValue(undefined);
const mockUpdateBeginnerLevel = jest.fn().mockResolvedValue(undefined);
const mockSetAppStateByKey = jest.fn().mockResolvedValue(undefined);

jest.mock('@/db/dao/student-model-dao', () => ({
  updateOnboardingData: (...args: unknown[]) => mockUpdateOnboardingData(...args),
}));
jest.mock('@/db/dao/teaching-state-dao', () => ({
  updateBeginnerLevel: (...args: unknown[]) => mockUpdateBeginnerLevel(...args),
}));
jest.mock('@/db/dao/basic-dao', () => ({
  setAppStateByKey: (...args: unknown[]) => mockSetAppStateByKey(...args),
}));

beforeEach(() => {
  jest.clearAllMocks();
});

const baseData: OnboardingData = {
  proficiency: 'beginner',
  focusAreas: ['structure'],
  cognitiveStyle: 'intuitive',
  writingGoal: '第一本书',
  completedAt: 1700000000,
};

describe('mapProficiencyToBeginnerLevel', () => {
  it('beginner → N0_ENGAGE', () => {
    expect(mapProficiencyToBeginnerLevel('beginner')).toBe('N0_ENGAGE');
  });
  it('elementary → N1_ELEMENTS', () => {
    expect(mapProficiencyToBeginnerLevel('elementary')).toBe('N1_ELEMENTS');
  });
  it('intermediate → N2_SCENE', () => {
    expect(mapProficiencyToBeginnerLevel('intermediate')).toBe('N2_SCENE');
  });
  it('advanced → N3_DIAGNOSE', () => {
    expect(mapProficiencyToBeginnerLevel('advanced')).toBe('N3_DIAGNOSE');
  });
});

describe('submitOnboarding', () => {
  it('beginner 用户：双写 onboarding_data + N0 + 兼容标志', async () => {
    await submitOnboarding('s-1', baseData);
    expect(mockUpdateOnboardingData).toHaveBeenCalledWith('s-1', baseData);
    expect(mockUpdateBeginnerLevel).toHaveBeenCalledWith('s-1', 'N0_ENGAGE');
    expect(mockSetAppStateByKey).toHaveBeenCalledWith('questionnaire_completed', 'true');
  });

  it('intermediate 用户：映射 N2_SCENE', async () => {
    const data: OnboardingData = { ...baseData, proficiency: 'intermediate' };
    await submitOnboarding('s-2', data);
    expect(mockUpdateBeginnerLevel).toHaveBeenCalledWith('s-2', 'N2_SCENE');
  });

  it('elementary 用户：映射 N1_ELEMENTS', async () => {
    const data: OnboardingData = { ...baseData, proficiency: 'elementary' };
    await submitOnboarding('s-2b', data);
    expect(mockUpdateBeginnerLevel).toHaveBeenCalledWith('s-2b', 'N1_ELEMENTS');
  });

  it('advanced 用户：映射 N3_DIAGNOSE', async () => {
    const data: OnboardingData = { ...baseData, proficiency: 'advanced' };
    await submitOnboarding('s-3', data);
    expect(mockUpdateBeginnerLevel).toHaveBeenCalledWith('s-3', 'N3_DIAGNOSE');
  });

  it('skipped=true：不设置 beginner_level，但仍写 onboarding_data + 兼容标志', async () => {
    const skipped: OnboardingData = {
      ...baseData,
      proficiency: 'beginner',
      skipped: true,
    };
    await submitOnboarding('s-skip', skipped);
    expect(mockUpdateOnboardingData).toHaveBeenCalledWith('s-skip', skipped);
    expect(mockUpdateBeginnerLevel).not.toHaveBeenCalled();
    expect(mockSetAppStateByKey).toHaveBeenCalledWith('questionnaire_completed', 'true');
  });

  it('执行顺序：双写成功后才 set beginner_level；updateOnboardingData 失败不继续', async () => {
    mockUpdateOnboardingData.mockRejectedValueOnce(new Error('write fail'));
    await expect(submitOnboarding('s-fail', baseData)).rejects.toThrow('write fail');
    expect(mockUpdateBeginnerLevel).not.toHaveBeenCalled();
    expect(mockSetAppStateByKey).not.toHaveBeenCalled();
  });

  it('updateBeginnerLevel 失败整体抛错，setAppStateByKey 不执行', async () => {
    mockUpdateBeginnerLevel.mockRejectedValueOnce(new Error('tx fail'));
    await expect(submitOnboarding('s-err', baseData)).rejects.toThrow('tx fail');
    expect(mockSetAppStateByKey).not.toHaveBeenCalled();
  });
});
