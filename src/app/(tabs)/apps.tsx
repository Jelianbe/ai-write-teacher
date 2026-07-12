import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { getDb } from '@/db';
import { createManuscript, listManuscripts, createBlankSession, listSessions } from '@/db/dao/basic-dao';
import { commitDiagnosis } from '@/db/dao/diagnosis-dao';
import type { DiagnosisResult } from '@/types/db';

interface DbTestResult {
  step: string;
  status: 'pending' | 'success' | 'error';
  message: string;
}

export default function AppsPage() {
  const [testResults, setTestResults] = useState<DbTestResult[]>([]);
  const [isTesting, setIsTesting] = useState(false);

  const addResult = (step: string, status: DbTestResult['status'], message: string) => {
    setTestResults((prev) => [...prev, { step, status, message }]);
  };

  const runDbTest = async () => {
    setIsTesting(true);
    setTestResults([]);

    try {
      addResult('初始化数据库', 'pending', '正在打开数据库...');
      const db = await getDb();
      addResult('初始化数据库', 'success', '数据库打开成功');

      addResult('验证 WAL 模式', 'pending', '检查 WAL 模式...');
      const walResult = await db.getFirstAsync<{ journal_mode: string }>('PRAGMA journal_mode');
      addResult('验证 WAL 模式', walResult?.journal_mode === 'wal' ? 'success' : 'error',
        `WAL 模式: ${walResult?.journal_mode ?? '未知'}`);

      addResult('验证外键约束', 'pending', '检查外键约束...');
      const fkResult = await db.getFirstAsync<{ foreign_keys: number }>('PRAGMA foreign_keys');
      addResult('验证外键约束', fkResult?.foreign_keys === 1 ? 'success' : 'error',
        `外键约束: ${fkResult?.foreign_keys === 1 ? '开启' : '关闭'}`);

      addResult('创建测试作品', 'pending', '正在创建...');
      const manuscriptId = await createManuscript({ title: '测试作品', genre: '小说' });
      addResult('创建测试作品', 'success', `作品 ID: ${manuscriptId}`);

      addResult('查询作品列表', 'pending', '正在查询...');
      const manuscripts = await listManuscripts();
      addResult('查询作品列表', 'success', `共 ${manuscripts.length} 个作品`);

      addResult('创建测试会话', 'pending', '正在创建...');
      const sessionId = await createBlankSession('测试会话');
      addResult('创建测试会话', 'success', `会话 ID: ${sessionId}`);

      addResult('查询会话列表', 'pending', '正在查询...');
      const sessions = await listSessions();
      addResult('查询会话列表', 'success', `共 ${sessions.length} 个会话`);

      addResult('诊断落库事务', 'pending', '正在执行四步事务...');
      const testDiagnosis: DiagnosisResult = {
        session_id: sessionId,
        message_id: 'test-message-001',
        syndromes: [
          { syndrome_id: 'syn-001', name: '测试症候', severity: 'L2', evidence: ['证据1'], explanation: '测试解释' },
        ],
        suggested_actions: ['测试动作'],
        confidence: 0.8,
      };
      const diagnosisId = await commitDiagnosis(testDiagnosis);
      addResult('诊断落库事务', 'success', `诊断 ID: ${diagnosisId}`);

      addResult('验证诊断摘要', 'pending', '检查 diagnosis_summary...');
      const session = await db.getFirstAsync<{ diagnosis_summary: string }>(
        `SELECT diagnosis_summary FROM sessions WHERE id = ?`,
        [sessionId],
      );
      const summary = JSON.parse(session?.diagnosis_summary ?? '{}');
      addResult('验证诊断摘要', 'success',
        `阶段: ${summary.current_phase}, 问题数: ${summary.total_problems}`);

      addResult('验证活跃问题', 'pending', '检查 active_problem...');
      const problems = await db.getAllAsync(
        `SELECT * FROM active_problem WHERE session_id = ?`,
        [sessionId],
      );
      addResult('验证活跃问题', 'success', `活跃问题数: ${problems.length}`);

    } catch (error) {
      addResult('测试失败', 'error', String(error));
    } finally {
      setIsTesting(false);
    }
  };

  useEffect(() => {
    runDbTest();
  }, []);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>应用</Text>
        <Text style={styles.subtitle}>功能入口 + 数据库状态</Text>
      </View>

      <View style={styles.content}>
        <Text style={styles.text}>数据库初始化验证</Text>
        {isTesting && <ActivityIndicator size="small" color="#6366f1" style={{ marginTop: 16 }} />}
        
        <View style={styles.testResults}>
          {testResults.map((result, index) => (
            <View key={index} style={styles.testRow}>
              <View style={[styles.statusDot, { backgroundColor: result.status === 'success' ? '#22c55e' : result.status === 'error' ? '#ef4444' : '#9ca3af' }]} />
              <Text style={styles.testStep}>{result.step}</Text>
              <Text style={[styles.testMessage, result.status === 'error' && { color: '#ef4444' }]}>
                {result.message}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.text}>后续功能占位</Text>
        <Text style={styles.hint}>P0 阶段：成长页 + 设置 + API 配置</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f9f8fb',
  },
  header: {
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1f2937',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
  },
  content: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    marginBottom: 16,
  },
  text: {
    fontSize: 16,
    color: '#374151',
    marginBottom: 12,
    fontWeight: '600',
  },
  hint: {
    fontSize: 14,
    color: '#9ca3af',
    fontStyle: 'italic',
  },
  testResults: {
    marginTop: 8,
  },
  testRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 4,
    flexShrink: 0,
  },
  testStep: {
    fontSize: 14,
    color: '#374151',
    fontWeight: '500',
    flexShrink: 0,
    width: 120,
  },
  testMessage: {
    fontSize: 14,
    color: '#6b7280',
    flex: 1,
  },
});
