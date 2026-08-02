import { useMemo, useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert } from 'react-native';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { getPresetTemplate, PRESET_TEMPLATE_IDS } from '@/data/card-templates';
import type { CharacterCard } from '@/types/db';

interface CardEditorProps {
  bookId: string;
  card?: CharacterCard | null;
  initialFields?: Record<string, string>;
  templateId: string;
  onSave: (input: {
    bookId: string;
    templateId: string;
    name: string;
    fields: Record<string, string>;
    sortOrder?: number;
  }) => void;
  onCancel: () => void;
}

export function CardEditor({ bookId, card, initialFields, templateId, onSave, onCancel }: CardEditorProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const templateMeta = getPresetTemplate(templateId);
  const isCustom = !PRESET_TEMPLATE_IDS.has(templateId);

  const [name, setName] = useState(card?.name ?? '');
  const [fields, setFields] = useState<Record<string, string>>({});

  useEffect(() => {
    const base: Record<string, string> = {};
    if (templateMeta) {
      for (const f of templateMeta.fields) {
        base[f.key] = initialFields?.[f.key] ?? '';
      }
    } else if (initialFields) {
      Object.assign(base, initialFields);
    }
    setFields(base);
    setName(card?.name ?? '');
  }, [card, initialFields, templateMeta]);

  const updateField = useCallback((key: string, value: string) => {
    setFields((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) {
      Alert.alert('提示', '请填写卡片名称');
      return;
    }
    onSave({
      bookId,
      templateId,
      name: trimmedName,
      fields,
      sortOrder: card?.sort_order,
    });
  };

  const fieldDefs = templateMeta?.fields ?? Object.keys(fields).map((k) => ({ key: k, label: k, placeholder: '', type: 'textarea' as const }));

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* 顶部操作栏 */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityRole="button" onPress={onCancel} style={styles.headerBtn} activeOpacity={0.7}>
            <Text style={styles.headerBtnText}>取消</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>{card ? '编辑卡片' : '新建卡片'}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={handleSave} style={styles.headerBtn} activeOpacity={0.7}>
            <Text style={[styles.headerBtnText, styles.headerBtnTextPrimary]}>保存</Text>
          </TouchableOpacity>
        </View>

        {/* 模板标签 */}
        <View style={styles.metaRow}>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{templateMeta?.label ?? (isCustom ? '自定义' : templateId)}</Text>
          </View>
        </View>

        {/* 名称 */}
        <View style={styles.fieldBox}>
          <Text style={styles.fieldLabel}>卡片名称</Text>
          <TextInput
            accessibilityLabel="卡片名称"
            accessibilityHint="输入卡片名称"
            style={styles.textInput}
            value={name}
            onChangeText={setName}
            placeholder="给这张卡片起个名字"
            placeholderTextColor={colors.textDisabled}
          />
        </View>

        {/* 动态字段 */}
        {fieldDefs.map((def) => (
          <View key={def.key} style={styles.fieldBox}>
            <Text style={styles.fieldLabel}>{def.label}</Text>
            {def.type === 'textarea' ? (
              <TextInput
                accessibilityLabel={def.label}
                accessibilityHint={`输入${def.label}`}
                style={[styles.textInput, styles.textarea]}
                value={fields[def.key] ?? ''}
                onChangeText={(v) => updateField(def.key, v)}
                placeholder={def.placeholder}
                placeholderTextColor={colors.textDisabled}
                multiline
                textAlignVertical="top"
              />
            ) : (
              <TextInput
                accessibilityLabel={def.label}
                accessibilityHint={`输入${def.label}`}
                style={styles.textInput}
                value={fields[def.key] ?? ''}
                onChangeText={(v) => updateField(def.key, v)}
                placeholder={def.placeholder}
                placeholderTextColor={colors.textDisabled}
              />
            )}
          </View>
        ))}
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
    metaRow: {
      flexDirection: 'row',
      marginBottom: spacing.lg,
    },
    tag: {
      backgroundColor: colors.brandSoft,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.xl,
    },
    tagText: {
      fontSize: typography.sm.fontSize,
      color: colors.brand,
      fontWeight: '600',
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
    textarea: {
      minHeight: 100,
      paddingTop: spacing.md,
    },
  });
}
