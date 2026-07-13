import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getDb } from '@/db';
import { createManuscript, listManuscripts, listChapters, createBlankSession, listSessions } from '@/db/dao/basic-dao';
import { commitDiagnosis } from '@/db/dao/diagnosis-dao';
import { getLlmConfig, saveLlmConfig, clearLlmConfig, testLlmConnection } from '@/services/llm-client';
import type { TestConnectionResult } from '@/services/llm-client';
import type { DiagnosisResult, Manuscript, Chapter } from '@/types/db';
import { perf } from '@/services/performance';

interface DbTestResult {
  step: string;
  status: 'pending' | 'success' | 'error';
  message: string;
}

export default function AppsPage() {
  const router = useRouter();
  const [testResults, setTestResults] = useState<DbTestResult[]>([]);
  const [isTesting, setIsTesting] = useState(false);

  // API 配置
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<TestConnectionResult | null>(null);

  // 写作诊断弹窗
  const [showDiagnosisPicker, setShowDiagnosisPicker] = useState(false);
  const [manuscripts, setManuscripts] = useState<Manuscript[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [chaptersMap, setChaptersMap] = useState<Record<string, Chapter[]>>({});

  // 开发者区域折叠
  const [showDevPanel, setShowDevPanel] = useState(false);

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
      const ms = await listManuscripts();
      addResult('查询作品列表', 'success', `共 ${ms.length} 个作品`);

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

    } catch (error) {
      addResult('测试失败', 'error', String(error));
    } finally {
      setIsTesting(false);
    }
  };

  useEffect(() => {
    loadApiConfig();
  }, []);

  const loadApiConfig = async () => {
    const perfMark = 'apps:loadApiConfig';
    perf.mark(perfMark);
    try {
      const config = await getLlmConfig();
      if (config) {
        setApiKey(config.apiKey);
        setBaseUrl(config.baseUrl);
        setModel(config.model);
      }
    } catch (e) {
      console.warn('[loadApiConfig]', e);
    } finally {
      setConfigLoaded(true);
      perf.measure('apps:loadApiConfig', perfMark);
    }
  };

  const handleSaveConfig = async () => {
    if (!apiKey.trim() || !baseUrl.trim() || !model.trim()) {
      Alert.alert('提示', '请填写完整的 API 配置');
      return;
    }
    setIsSaving(true);
    try {
      await saveLlmConfig({
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim().replace(/\/$/, ''),
        model: model.trim(),
      });
      Alert.alert('成功', 'API 配置已保存');
    } catch (e) {
      Alert.alert('失败', e instanceof Error ? e.message : '保存失败');
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim() || !baseUrl.trim() || !model.trim()) {
      setConnResult({ success: false, message: '请先填写完整的 API 配置' });
      return;
    }
    setIsTestingConn(true);
    setConnResult(null);
    try {
      await saveLlmConfig({
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim().replace(/\/$/, ''),
        model: model.trim(),
      });
      const result = await testLlmConnection();
      setConnResult(result);
    } catch (e) {
      setConnResult({
        success: false,
        message: e instanceof Error ? e.message : '测试失败',
      });
    } finally {
      setIsTestingConn(false);
    }
  };

  const handleClearConfig = () => {
    Alert.alert(
      '清空配置',
      '确定清空所有 API 配置吗？',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '清空',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearLlmConfig();
              setApiKey('');
              setBaseUrl('');
              setModel('');
              setConnResult(null);
            } catch (e) {
              Alert.alert('失败', e instanceof Error ? e.message : '清空失败');
            }
          },
        },
      ],
    );
  };

  // 写作诊断相关
  const loadManuscriptsForDiagnosis = async () => {
    const list = await listManuscripts();
    setManuscripts(list);
  };

  const handleOpenDiagnosisPicker = () => {
    setShowDiagnosisPicker(true);
    loadManuscriptsForDiagnosis();
  };

  const handleToggleExpand = async (manuscriptId: string) => {
    if (expandedId === manuscriptId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(manuscriptId);
    if (!chaptersMap[manuscriptId]) {
      const chapters = await listChapters(manuscriptId);
      setChaptersMap((prev) => ({ ...prev, [manuscriptId]: chapters }));
    }
  };

  const handleStartDiagnosis = async (manuscriptId: string, chapter: Chapter) => {
    setShowDiagnosisPicker(false);
    
    if (chapter.content.trim().length < 100) {
      Alert.alert('内容太短', '章节内容少于 100 字，请先编辑章节');
      return;
    }

    // 跳转到对话页并发送诊断请求
    router.push({
      pathname: '/',
      params: {
        startDiagnosis: 'true',
        chapterId: chapter.id,
        manuscriptId,
      },
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <Text style={styles.title}>应用</Text>
        <Text style={styles.subtitle}>写作辅助工具箱</Text>
      </View>

      {/* 工具箱入口 */}
      <View style={styles.toolboxSection}>
        <Text style={styles.sectionTitle}>写作工具</Text>
        
        <TouchableOpacity style={styles.toolCard} onPress={handleOpenDiagnosisPicker}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>🔍</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>写作诊断</Text>
            <Text style={styles.toolDesc}>选择章节，AI 分析写作问题</Text>
          </View>
          <Text style={styles.toolArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>✨</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>智能续写</Text>
            <Text style={styles.toolDesc}>AI 帮你延续故事（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>📋</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>大纲规划</Text>
            <Text style={styles.toolDesc}>AI 协助梳理故事结构（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.toolCard, styles.toolCardDisabled]}>
          <View style={styles.toolIcon}>
            <Text style={styles.toolIconText}>🎭</Text>
          </View>
          <View style={styles.toolInfo}>
            <Text style={styles.toolName}>角色卡生成</Text>
            <Text style={styles.toolDesc}>AI 帮你完善角色设定（即将上线）</Text>
          </View>
          <Text style={styles.toolBadge}>开发中</Text>
        </TouchableOpacity>
      </View>

      {/* 快捷入口 */}
      <View style={styles.quickSection}>
        <Text style={styles.sectionTitle}>快捷入口</Text>
        
        <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/bookshelf')}>
          <Text style={styles.quickIcon}>📚</Text>
          <Text style={styles.quickName}>书架</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.quickCard} onPress={() => router.push('/')}>
          <Text style={styles.quickIcon}>💬</Text>
          <Text style={styles.quickName}>对话</Text>
        </TouchableOpacity>
      </View>

      {/* 开发者区域（可折叠） */}
      <TouchableOpacity 
        style={styles.devToggle} 
        onPress={() => setShowDevPanel(!showDevPanel)}
      >
        <Text style={styles.devToggleText}>
          {showDevPanel ? '▼ 开发者工具' : '▶ 开发者工具'}
        </Text>
      </TouchableOpacity>

      {showDevPanel && (
        <View style={styles.devPanel}>
          {/* 数据库测试 */}
          <View style={styles.devSection}>
            <Text style={styles.devSectionTitle}>数据库初始化验证</Text>
            <TouchableOpacity style={styles.testRunBtn} onPress={runDbTest} disabled={isTesting}>
              {isTesting ? (
                <ActivityIndicator size="small" color="#6366f1" />
              ) : (
                <Text style={styles.testRunBtnText}>运行测试</Text>
              )}
            </TouchableOpacity>
            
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

          {/* API 配置 */}
          <View style={styles.devSection}>
            <Text style={styles.devSectionTitle}>API 配置</Text>
            {configLoaded && !apiKey && !baseUrl && !model && (
              <Text style={styles.guideHint}>尚未配置 API，请填写以下信息以启用对话功能</Text>
            )}

            <Text style={styles.label}>API Key</Text>
            <TextInput
              style={styles.configInput}
              value={apiKey}
              onChangeText={setApiKey}
              placeholder="sk-..."
              placeholderTextColor="#9ca3af"
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />

            <Text style={styles.label}>Base URL</Text>
            <TextInput
              style={styles.configInput}
              value={baseUrl}
              onChangeText={setBaseUrl}
              placeholder="https://api.deepseek.com"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />

            <Text style={styles.label}>Model</Text>
            <TextInput
              style={styles.configInput}
              value={model}
              onChangeText={setModel}
              placeholder="deepseek-v4-flash"
              placeholderTextColor="#9ca3af"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.saveButton, isSaving && styles.saveButtonDisabled, { flex: 1 }]}
                onPress={handleSaveConfig}
                disabled={isSaving}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Text style={styles.saveText}>保存配置</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.testButton, isTestingConn && styles.testButtonDisabled, { flex: 1 }]}
                onPress={handleTestConnection}
                disabled={isTestingConn}
              >
                {isTestingConn ? (
                  <ActivityIndicator size="small" color="#6366f1" />
                ) : (
                  <Text style={styles.testButtonText}>测试连接</Text>
                )}
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.fillButton}
              onPress={() => {
                // 仅填充非敏感的预设字段，apiKey 必须由用户自行输入并保存到 SecureStore
                setBaseUrl('https://api.deepseek.com');
                setModel('deepseek-v4-flash');
              }}
              disabled={isSaving || isTestingConn}
            >
              <Text style={styles.fillText}>填充示例配置</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.clearButton}
              onPress={handleClearConfig}
              disabled={isSaving || isTestingConn}
            >
              <Text style={styles.clearText}>清空配置</Text>
            </TouchableOpacity>

            {connResult && (
              <View style={[styles.connResultBox, connResult.success ? styles.connSuccess : styles.connError]}>
                <Text style={styles.connResultText}>
                  {connResult.success ? '✅ ' : '❌ '}{connResult.message}
                </Text>
              </View>
            )}
          </View>
        </View>
      )}

      {/* 写作诊断选择弹窗 */}
      <Modal
        visible={showDiagnosisPicker}
        transparent
        animationType="slide"
        onRequestClose={() => setShowDiagnosisPicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDiagnosisPicker(false)}
        >
          <TouchableOpacity
            style={styles.modalContent}
            activeOpacity={1}
            onPress={(e) => e.stopPropagation()}
          >
            <View style={styles.modalHandle} />
            <Text style={styles.modalTitle}>选择要诊断的章节</Text>
            <Text style={styles.modalSubtitle}>选择一个章节进行写作分析</Text>

            {manuscripts.length === 0 ? (
              <View style={styles.modalEmpty}>
                <Text style={styles.modalEmptyText}>还没有作品</Text>
                <TouchableOpacity onPress={() => { setShowDiagnosisPicker(false); router.push('/bookshelf'); }}>
                  <Text style={styles.modalEmptyLink}>去书架创建 →</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <ScrollView style={styles.modalList}>
                {manuscripts.map((m) => (
                  <View key={m.id}>
                    <TouchableOpacity
                      style={styles.modalManuscriptRow}
                      onPress={() => handleToggleExpand(m.id)}
                    >
                      <Text style={styles.modalManuscriptTitle}>{m.title}</Text>
                      <Text style={styles.modalChevron}>{expandedId === m.id ? '▼' : '▶'}</Text>
                    </TouchableOpacity>

                    {expandedId === m.id && (
                      <View style={styles.modalChapterList}>
                        {chaptersMap[m.id]?.length === 0 ? (
                          <Text style={styles.modalNoChapters}>暂无章节</Text>
                        ) : (
                          chaptersMap[m.id]?.map((ch) => (
                            <TouchableOpacity
                              key={ch.id}
                              style={styles.modalChapterRow}
                              onPress={() => handleStartDiagnosis(m.id, ch)}
                            >
                              <View style={styles.modalChapterInfo}>
                                <Text style={styles.modalChapterTitle}>{ch.title}</Text>
                                <Text style={styles.modalChapterWords}>{ch.word_count} 字</Text>
                              </View>
                              <Text style={styles.modalChapterArrow}>›</Text>
                            </TouchableOpacity>
                          ))
                        )}
                      </View>
                    )}
                  </View>
                ))}
              </ScrollView>
            )}

            <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowDiagnosisPicker(false)}>
              <Text style={styles.modalCancelText}>取消</Text>
            </TouchableOpacity>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 16,
    paddingBottom: 120,
    backgroundColor: '#f9f8fb',
  },
  header: {
    marginBottom: 20,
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  toolboxSection: {
    marginBottom: 20,
  },
  toolCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  toolCardDisabled: {
    opacity: 0.6,
  },
  toolIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#eef2ff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolIconText: {
    fontSize: 20,
  },
  toolInfo: {
    flex: 1,
    marginLeft: 12,
  },
  toolName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 2,
  },
  toolDesc: {
    fontSize: 13,
    color: '#6b7280',
  },
  toolArrow: {
    fontSize: 20,
    color: '#9ca3af',
  },
  toolBadge: {
    fontSize: 12,
    color: '#6b7280',
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  quickSection: {
    marginBottom: 20,
  },
  quickCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 14,
    marginRight: 12,
    width: 100,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  quickIcon: {
    fontSize: 24,
    marginBottom: 6,
  },
  quickName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  devToggle: {
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  devToggleText: {
    fontSize: 14,
    color: '#6b7280',
    fontWeight: '500',
  },
  devPanel: {
    marginBottom: 20,
  },
  devSection: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  devSectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 12,
  },
  testRunBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  testRunBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  testResults: {
    marginTop: 8,
  },
  testRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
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
    fontSize: 13,
    color: '#374151',
    fontWeight: '500',
    flexShrink: 0,
    width: 100,
  },
  testMessage: {
    fontSize: 13,
    color: '#6b7280',
    flex: 1,
  },
  label: {
    fontSize: 13,
    color: '#6b7280',
    marginTop: 8,
    marginBottom: 4,
    fontWeight: '500',
  },
  configInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#1f2937',
    backgroundColor: '#f9f8fb',
  },
  saveButton: {
    backgroundColor: '#6366f1',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    backgroundColor: '#c7d2fe',
  },
  saveText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
  },
  buttonRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  testButton: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#6366f1',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  testButtonDisabled: {
    borderColor: '#c7d2fe',
    opacity: 0.6,
  },
  testButtonText: {
    color: '#6366f1',
    fontSize: 14,
    fontWeight: '600',
  },
  clearButton: {
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  clearText: {
    color: '#ef4444',
    fontSize: 13,
    fontWeight: '500',
  },
  fillButton: {
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  fillText: {
    color: '#374151',
    fontSize: 13,
    fontWeight: '500',
  },
  connResultBox: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  connSuccess: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  connError: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
  },
  connResultText: {
    fontSize: 13,
    color: '#1f2937',
  },
  guideHint: {
    fontSize: 12,
    color: '#dc2626',
    marginBottom: 12,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 8,
    paddingBottom: 24,
    maxHeight: '75%',
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#e5e7eb',
    alignSelf: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    textAlign: 'center',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 16,
    paddingHorizontal: 16,
  },
  modalList: {
    maxHeight: 400,
    paddingHorizontal: 16,
  },
  modalManuscriptRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  modalManuscriptTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1f2937',
  },
  modalChevron: {
    fontSize: 12,
    color: '#9ca3af',
  },
  modalChapterList: {
    backgroundColor: '#f9fafb',
    paddingLeft: 16,
  },
  modalNoChapters: {
    padding: 16,
    fontSize: 13,
    color: '#9ca3af',
  },
  modalChapterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  modalChapterInfo: {
    flex: 1,
  },
  modalChapterTitle: {
    fontSize: 14,
    color: '#374151',
    marginBottom: 2,
  },
  modalChapterWords: {
    fontSize: 12,
    color: '#9ca3af',
  },
  modalChapterArrow: {
    fontSize: 18,
    color: '#6366f1',
  },
  modalEmpty: {
    padding: 32,
    alignItems: 'center',
  },
  modalEmptyText: {
    fontSize: 15,
    color: '#6b7280',
    marginBottom: 8,
  },
  modalEmptyLink: {
    fontSize: 14,
    color: '#6366f1',
    fontWeight: '500',
  },
  modalCancelBtn: {
    marginHorizontal: 16,
    marginTop: 12,
    paddingVertical: 14,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    color: '#374151',
    fontWeight: '500',
  },
});