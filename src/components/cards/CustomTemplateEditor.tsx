import { useMemo, useState, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';

interface TemplateFieldInput {
  key: string;
  label: string;
  placeholder: string;
}

interface CustomTemplateEditorProps {
  onSave: (template: { label: string; description: string; fields: TemplateFieldInput[] }) => void;
  onCancel: () => void;
}

export function CustomTemplateEditor({ onSave, onCancel }: CustomTemplateEditorProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [fields, setFields] = useState<TemplateFieldInput[]>([
    { key: '', label: '', placeholder: '' },
  ]);

  const addField = useCallback(() => {
    setFields((prev) => [...prev, { key: '', label: '', placeholder: '' }]);
  }, []);

  const removeField = useCallback((index: number) => {
    setFields((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const updateField = useCallback((index: number, patch: Partial<TemplateFieldInput>) => {
    setFields((prev) => prev.map((f, i) => (i === index ? { ...f, ...patch } : f)));
  }, []);

  const handleSave = () => {
    const trimmedLabel = label.trim();
    if (!trimmedLabel) {
      Alert.alert('提示', '请填写模板名称');
      return;
    }
    const validFields = fields.filter((f) => f.key.trim() && f.label.trim());
    if (validFields.length === 0) {
      Alert.alert('提示', '至少添加一个有效字段');
      return;
    }
    onSave({
      label: trimmedLabel,
      description: description.trim(),
      fields: validFields.map((f) => ({
        key: f.key.trim(),
        label: f.label.trim(),
        placeholder: f.placeholder.trim(),
      })),
    });
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={styles.headerBtn} activeOpacity={0.7}>
            <Text style={styles.headerBtnText}>取消</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>自定义模板</Text>
          <TouchableOpacity accessibilityRole="button" onPress={handleSave} style={styles.headerBtn} activeOpacity={0.7}>
            <Text style={[styles.headerBtnText, styles.headerBtnTextPrimary]}>保存</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.fieldBox}>
          <Text style={styles.fieldLabel}>模板名称</Text>
          <TextInput
            accessibilityLabel="模板名称"
            accessibilityHint="输入模板名称"
            style={styles.textInput}
            value={label}
            onChangeText={setLabel}
            placeholder="例如：道具卡 / 事件卡"
            placeholderTextColor={colors.textDisabled}
          />
        </View>

        <View style={styles.fieldBox}>
          <Text style={styles.fieldLabel}>描述（可选）</Text>
          <TextInput
            accessibilityLabel="模板描述"
            accessibilityHint="输入模板描述"
            style={styles.textInput}
            value={description}
            onChangeText={setDescription}
            placeholder="这个模板用来记录什么内容？"
            placeholderTextColor={colors.textDisabled}
          />
        </View>

        <Text style={styles.sectionLabel}>字段定义</Text>
        {fields.map((f, idx) => (
          <View key={idx} style={styles.fieldRow}>
            <View style={styles.fieldInputs}>
              <TextInput
                accessibilityLabel={`字段 ${idx + 1} 标识`}
                accessibilityHint="输入字段标识"
                style={[styles.textInput, styles.smallInput]}
                value={f.key}
                onChangeText={(v) => updateField(idx, { key: v })}
                placeholder="标识（英文）"
                placeholderTextColor={colors.textDisabled}
                autoCapitalize="none"
              />
              <TextInput
                accessibilityLabel={`字段 ${idx + 1} 名称`}
                accessibilityHint="输入字段显示名称"
                style={[styles.textInput, styles.smallInput]}
                value={f.label}
                onChangeText={(v) => updateField(idx, { label: v })}
                placeholder="显示名称"
                placeholderTextColor={colors.textDisabled}
              />
              <TextInput
                accessibilityLabel={`字段 ${idx + 1} 提示`}
                accessibilityHint="输入字段占位提示"
                style={[styles.textInput, styles.smallInput]}
                value={f.placeholder}
                onChangeText={(v) => updateField(idx, { placeholder: v })}
                placeholder="占位提示（可选）"
                placeholderTextColor={colors.textDisabled}
              />
            </View>
            {fields.length > 1 && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="删除字段"
                accessibilityHint="删除此字段定义"
                onPress={() => removeField(idx)}
                style={styles.removeBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={iconSize.md} color={colors.danger} />
              </TouchableOpacity>
            )}
          </View>
        ))}

        <TouchableOpacity accessibilityRole="button" style={styles.addBtn} onPress={addField} activeOpacity={0.7}>
          <Ionicons name="add-outline" size={iconSize.md} color={colors.brand} />
          <Text style={styles.addBtnText}>添加字段</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgApp,
    },
    scroll: {
      padding: spacing.lg,
      paddingBottom: spacing.xxl,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.lg,
    },
    headerBtn: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.base,
    },
    headerBtnText: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    headerBtnTextPrimary: {
      color: colors.brand,
      fontWeight: '600',
    },
    headerTitle: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    fieldBox: {
      marginBottom: spacing.lg,
    },
    fieldLabel: {
      fontSize: typography.md.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
      marginBottom: spacing.md,
    },
    sectionLabel: {
      fontSize: typography.md.fontSize,
      color: colors.textSecondary,
      fontWeight: '600',
      marginTop: spacing.base,
      marginBottom: spacing.md,
    },
    textInput: {
      fontSize: typography.base.fontSize,
      color: colors.textPrimary,
      backgroundColor: colors.bgSoftest,
      borderRadius: radius.lg,
      paddingHorizontal: spacing.base,
      paddingVertical: spacing.md,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    smallInput: {
      marginBottom: spacing.sm,
    },
    fieldRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginBottom: spacing.lg,
    },
    fieldInputs: {
      flex: 1,
    },
    removeBtn: {
      padding: spacing.sm,
      marginLeft: spacing.sm,
      marginTop: spacing.sm,
    },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.base,
      borderRadius: radius.lg,
      backgroundColor: colors.brandSoft,
      gap: spacing.sm,
    },
    addBtnText: {
      fontSize: typography.base.fontSize,
      color: colors.brand,
      fontWeight: '500',
    },
  });
}
