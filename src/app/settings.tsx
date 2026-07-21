import { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { PageHeader } from '@/components/shared/PageHeader';
import { getLlmConfig, saveLlmConfig, clearLlmConfig, testLlmConnection } from '@/services/llm-client';
import type { TestConnectionResult } from '@/services/llm-client';
import { logWarn } from '@/services/error-logger';
import { getDb } from '@/db';
import { colors, spacing, radius, typography, shadows } from '@/config/theme';
import { showToast } from '@/store/toast-store';

const APP_VERSION = '1.0.0';

export default function SettingsPage() {
  const router = useRouter();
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
    try {
      const config = await getLlmConfig();
      if (config) {
        setApiKey(config.apiKey);
        setBaseUrl(config.baseUrl);
        setModel(config.model);
      }
    } catch (e) {
      logWarn('加载 API 配置失败', { context: { error: String(e) } });
    } finally {
      setConfigLoaded(true);
    }
  };

  const handleSaveConfig = async () => {
    if (!apiKey.trim() || !baseUrl.trim() || !model.trim()) {
      showToast('请填写完整的 API 配置', 'warning');
      return;
    }
    setIsSaving(true);
    try {
      await saveLlmConfig({
        apiKey: apiKey.trim(),
        baseUrl: baseUrl.trim().replace(/\/$/, ''),
        model: model.trim(),
      });
      showToast('API 配置已保存', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : '保存失败', 'error');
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
              showToast(e instanceof Error ? e.message : '清空失败', 'error');
            }
          },
        },
      ],
    );
  };

  const handleClearCache = () => {
    Alert.alert(
      '清除缓存',
      '这将清除所有本地缓存数据（不包括作品和章节内容）。确定继续吗？',
      [
        { text: '取消', style: 'cancel' },
        {
          text: '清除',
          style: 'destructive',
          onPress: async () => {
            try {
              const db = await getDb();
              await db.runAsync('DELETE FROM chat_sessions WHERE id NOT IN (SELECT DISTINCT session_id FROM messages)');
              showToast('缓存已清除', 'success');
            } catch (e) {
              showToast(e instanceof Error ? e.message : '清除失败', 'error');
            }
          },
        },
      ],
    );
  };

  const handleFeedback = () => {
    Alert.alert(
      '反馈',
      '遇到问题或有建议？请通过以下方式联系我们：\n\n邮箱：feedback@yuesheng.app',
      [{ text: '知道了', style: 'default' }],
    );
  };

  return (
    <>
      <PageHeader title="设置" breadcrumbs={['应用', '设置']} onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">

      {/* API 配置 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>API 配置</Text>
        <Text style={styles.sectionDesc}>配置大语言模型连接参数，用于写作诊断与智能对话</Text>

        {configLoaded && !apiKey && !baseUrl && !model && (
          <View style={styles.warningBanner}>
            <Text style={styles.warningBannerText}>尚未配置 API，请填写以下信息以启用对话功能</Text>
          </View>
        )}

        <Text style={styles.label}>API Key</Text>
        <TextInput
          accessibilityLabel="API密钥"
          accessibilityHint="输入大语言模型的API密钥"
          style={styles.input}
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="sk-..."
          placeholderTextColor={colors.textDisabled}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
        />

        <Text style={styles.label}>Base URL</Text>
        <TextInput
          accessibilityLabel="接口地址"
          accessibilityHint="输入API服务的基础地址URL"
          style={styles.input}
          value={baseUrl}
          onChangeText={setBaseUrl}
          placeholder="https://api.deepseek.com"
          placeholderTextColor={colors.textDisabled}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
        />

        <Text style={styles.label}>Model</Text>
        <TextInput
          accessibilityLabel="模型名称"
          accessibilityHint="输入要使用的模型名称"
          style={styles.input}
          value={model}
          onChangeText={setModel}
          placeholder="deepseek-v4-flash"
          placeholderTextColor={colors.textDisabled}
          autoCapitalize="none"
          autoCorrect={false}
        />

        <View style={styles.buttonRow}>
          <TouchableOpacity accessibilityRole="button"
            style={[styles.primaryBtn, isSaving && styles.btnDisabled, { flex: 1 }]}
            onPress={handleSaveConfig}
            disabled={isSaving}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color={colors.textOnBrand} />
            ) : (
              <Text style={styles.primaryBtnText}>保存配置</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity accessibilityRole="button"
            style={[styles.secondaryBtn, isTestingConn && styles.btnDisabled, { flex: 1 }]}
            onPress={handleTestConnection}
            disabled={isTestingConn}
          >
            {isTestingConn ? (
              <ActivityIndicator size="small" color={colors.brand} />
            ) : (
              <Text style={styles.secondaryBtnText}>测试连接</Text>
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity accessibilityRole="button"
          style={styles.tertiaryBtn}
          onPress={() => {
            setBaseUrl('https://api.deepseek.com');
            setModel('deepseek-v4-flash');
          }}
          disabled={isSaving || isTestingConn}
        >
          <Text style={styles.tertiaryBtnText}>填充示例配置</Text>
        </TouchableOpacity>

        <TouchableOpacity accessibilityRole="button"
          style={styles.clearBtn}
          onPress={handleClearConfig}
          disabled={isSaving || isTestingConn}
        >
          <Text style={styles.clearBtnText}>清空配置</Text>
        </TouchableOpacity>

        {connResult && (
          <View style={[styles.resultBox, connResult.success ? styles.resultSuccess : styles.resultError]}>
            <Text style={styles.resultText}>
              {connResult.success ? '✓ ' : '✗ '}{connResult.message}
            </Text>
          </View>
        )}
      </View>

      {/* 维护 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>维护</Text>

        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel="清除缓存"
          accessibilityHint="清除本地缓存数据"
          style={styles.actionRow}
          onPress={handleClearCache}
        >
          <Text style={styles.actionLabel}>清除缓存</Text>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>

        <View style={styles.aboutDivider} />

        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel="反馈建议"
          accessibilityHint="打开反馈联系方式"
          style={styles.actionRow}
          onPress={handleFeedback}
        >
          <Text style={styles.actionLabel}>反馈建议</Text>
          <Text style={styles.actionArrow}>→</Text>
        </TouchableOpacity>
      </View>

      {/* 关于 */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>关于</Text>

        <View style={styles.aboutRow}>
          <Text style={styles.aboutLabel}>应用名称</Text>
          <Text style={styles.aboutValue}>月笙写作教练</Text>
        </View>

        <View style={styles.aboutDivider} />

        <View style={styles.aboutRow}>
          <Text style={styles.aboutLabel}>版本</Text>
          <Text style={styles.aboutValue}>v{APP_VERSION}</Text>
        </View>

        <View style={styles.aboutDivider} />

        <View style={styles.aboutRow}>
          <Text style={styles.aboutLabel}>包名</Text>
          <Text style={styles.aboutValue} selectable>com.yuesheng.writingcoach</Text>
        </View>
      </View>
    </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: spacing.lg,
    paddingBottom: spacing.massive,
    backgroundColor: colors.bgApp,
  },
  section: {
    backgroundColor: colors.bgCard,
    borderRadius: radius.xl2,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    ...shadows.card,
  },
  sectionTitle: {
    fontSize: typography.headingSm.fontSize,
    lineHeight: typography.headingSm.lineHeight,
    fontWeight: typography.headingSm.fontWeight,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  sectionDesc: {
    fontSize: typography.md.fontSize,
    lineHeight: typography.md.lineHeight,
    color: colors.textTertiary,
    marginBottom: spacing.lg,
  },
  warningBanner: {
    backgroundColor: colors.dangerBg,
    borderRadius: radius.base,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.base,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
  },
  warningBannerText: {
    fontSize: typography.md.fontSize,
    color: colors.dangerText,
  },
  label: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textSecondary,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    fontWeight: '500',
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.base,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md2,
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
    backgroundColor: colors.bgSubtle,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  primaryBtn: {
    backgroundColor: colors.brand,
    borderRadius: radius.base,
    paddingVertical: spacing.base,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: colors.textOnBrand,
    fontSize: typography.base.fontSize,
    fontWeight: '600',
  },
  secondaryBtn: {
    backgroundColor: colors.brandSoft,
    borderWidth: 1,
    borderColor: colors.brand,
    borderRadius: radius.base,
    paddingVertical: spacing.base,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: colors.brand,
    fontSize: typography.base.fontSize,
    fontWeight: '600',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  tertiaryBtn: {
    backgroundColor: colors.bgSubtle,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.base,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.md,
  },
  tertiaryBtnText: {
    color: colors.textSecondary,
    fontSize: typography.headingXs.fontSize,
    fontWeight: '500',
  },
  clearBtn: {
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  clearBtnText: {
    color: colors.dangerText,
    fontSize: typography.headingXs.fontSize,
    fontWeight: '500',
  },
  resultBox: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderRadius: radius.base,
    borderWidth: 1,
  },
  resultSuccess: {
    backgroundColor: colors.severityBg.L1,
    borderColor: colors.success,
  },
  resultError: {
    backgroundColor: colors.dangerBg,
    borderColor: colors.dangerBorder,
  },
  resultText: {
    fontSize: typography.headingXs.fontSize,
    color: colors.textPrimary,
  },
  aboutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.base,
  },
  aboutLabel: {
    fontSize: typography.base.fontSize,
    color: colors.textSecondary,
  },
  aboutValue: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
  },
  aboutDivider: {
    height: 1,
    backgroundColor: colors.divider,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.base,
  },
  actionLabel: {
    fontSize: typography.base.fontSize,
    color: colors.textPrimary,
  },
  actionArrow: {
    fontSize: typography.base.fontSize,
    color: colors.textDisabled,
  },
});
