import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { getLlmConfig, saveLlmConfig, clearLlmConfig, testLlmConnection } from '@/services/llm-client';
import type { TestConnectionResult } from '@/services/llm-client';
import { perf } from '@/services/performance';

export default function ApiConfigPanel() {
  const [apiKey, setApiKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [model, setModel] = useState('');
  const [configLoaded, setConfigLoaded] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTestingConn, setIsTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<TestConnectionResult | null>(null);

  useEffect(() => {
    loadApiConfig();
  }, []);

  const loadApiConfig = async () => {
    const perfMark = 'api-config:loadApiConfig';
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
      perf.measure('api-config:loadApiConfig', perfMark);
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

  return (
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
  );
}

const styles = StyleSheet.create({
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
});
