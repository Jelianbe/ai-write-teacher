import { usePracticeStore } from '../practice-store';
import type { PracticeTask } from '../practice-store';

const baseTask: PracticeTask = {
  syndromeId: 'P001',
  syndromeName: '逻辑跳跃',
  severity: 'L2',
  taskDescription: '请根据以下主题写一段短文',
  taskGoal: '保持逻辑连贯',
};

describe('practice-store', () => {
  beforeEach(() => {
    usePracticeStore.setState({
      activePracticeTask: null,
      trainingResult: null,
    });
  });

  describe('初始状态', () => {
    test('activePracticeTask 为 null', () => {
      expect(usePracticeStore.getState().activePracticeTask).toBeNull();
    });

    test('trainingResult 为 null', () => {
      expect(usePracticeStore.getState().trainingResult).toBeNull();
    });
  });

  describe('startPractice', () => {
    test('设置 activePracticeTask', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      expect(usePracticeStore.getState().activePracticeTask).toEqual(baseTask);
    });

    test('覆盖已有练习任务', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      const another: PracticeTask = { ...baseTask, syndromeId: 'P002', syndromeName: '论证不足' };
      await usePracticeStore.getState().startPractice('s1', another);
      expect(usePracticeStore.getState().activePracticeTask).toEqual(another);
    });
  });

  describe('submitPractice', () => {
    test('提交后清除 activePracticeTask', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      await usePracticeStore.getState().submitPractice('s1', '这是我的回答');
      expect(usePracticeStore.getState().activePracticeTask).toBeNull();
    });
  });

  describe('skipPractice', () => {
    test('跳过练习后清除 activePracticeTask', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      await usePracticeStore.getState().skipPractice();
      expect(usePracticeStore.getState().activePracticeTask).toBeNull();
    });
  });

  describe('setTrainingResult', () => {
    test('设置 passed', () => {
      usePracticeStore.getState().setTrainingResult('passed');
      expect(usePracticeStore.getState().trainingResult).toBe('passed');
    });

    test('设置 partial', () => {
      usePracticeStore.getState().setTrainingResult('partial');
      expect(usePracticeStore.getState().trainingResult).toBe('partial');
    });

    test('设置 failed', () => {
      usePracticeStore.getState().setTrainingResult('failed');
      expect(usePracticeStore.getState().trainingResult).toBe('failed');
    });

    test('重置为 null', () => {
      usePracticeStore.getState().setTrainingResult('passed');
      usePracticeStore.getState().setTrainingResult(null);
      expect(usePracticeStore.getState().trainingResult).toBeNull();
    });
  });

  describe('confirmAbandonPractice', () => {
    test('放弃练习后清除 activePracticeTask', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      await usePracticeStore.getState().confirmAbandonPractice();
      expect(usePracticeStore.getState().activePracticeTask).toBeNull();
    });
  });

  describe('resetPracticeState', () => {
    test('重置所有状态', async () => {
      await usePracticeStore.getState().startPractice('s1', baseTask);
      usePracticeStore.getState().setTrainingResult('passed');
      usePracticeStore.getState().resetPracticeState();
      expect(usePracticeStore.getState().activePracticeTask).toBeNull();
      expect(usePracticeStore.getState().trainingResult).toBeNull();
    });
  });

  describe('debugInjectPractice', () => {
    test('注入调试练习任务', async () => {
      await usePracticeStore.getState().debugInjectPractice(baseTask);
      expect(usePracticeStore.getState().activePracticeTask).toEqual(baseTask);
    });
  });
});
