import { useMemo } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, radius, typography, iconSize, useThemeColors, type ThemeColors } from '@/config/theme';
import { PRESET_TEMPLATES } from '@/data/card-templates';

interface TemplatePickerSheetProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (templateId: string) => void;
  onCustom: () => void;
}

export function TemplatePickerSheet({ visible, onClose, onSelect, onCustom }: TemplatePickerSheetProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity accessibilityRole="button" style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity accessibilityRole="button" style={styles.sheet} activeOpacity={1} onPress={(e) => e.stopPropagation()}>
          <View style={styles.handle} />
          <Text style={styles.title}>选择卡片模板</Text>
          <Text style={styles.subtitle}>根据内容类型选择合适模板，后续可随时修改</Text>

          <View style={styles.grid}>
            {PRESET_TEMPLATES.map((tmpl) => (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={tmpl.label}
                accessibilityHint={`选择${tmpl.label}模板`}
                key={tmpl.templateId}
                style={styles.card}
                onPress={() => {
                  onSelect(tmpl.templateId);
                  onClose();
                }}
                activeOpacity={0.7}
              >
                <View style={styles.iconWrap}>
                  <Ionicons name={iconForTemplate(tmpl.templateId)} size={iconSize.lg} color={colors.brand} />
                </View>
                <Text style={styles.cardLabel}>{tmpl.label}</Text>
                <Text style={styles.cardDesc} numberOfLines={2}>
                  {tmpl.description}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            style={styles.customBtn}
            onPress={() => {
              onCustom();
              onClose();
            }}
            activeOpacity={0.7}
          >
            <Ionicons name="add-circle-outline" size={iconSize.md} color={colors.textSecondary} />
            <Text style={styles.customText}>自定义模板</Text>
          </TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function iconForTemplate(templateId: string): keyof typeof Ionicons.glyphMap {
  switch (templateId) {
    case 'character':
      return 'person-outline';
    case 'worldview':
      return 'planet-outline';
    case 'faction':
      return 'shield-outline';
    case 'location':
      return 'location-outline';
    default:
      return 'cube-outline';
  }
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: colors.overlayStrong,
      justifyContent: 'flex-end',
    },
    sheet: {
      backgroundColor: colors.bgApp,
      borderTopLeftRadius: radius.xxl,
      borderTopRightRadius: radius.xxl,
      paddingTop: spacing.md,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.lg,
      maxHeight: '80%',
    },
    handle: {
      width: spacing.xxxl,
      height: 4,
      borderRadius: radius.xs,
      backgroundColor: colors.borderSolid,
      alignSelf: 'center',
      marginBottom: spacing.base,
    },
    title: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      textAlign: 'center',
      marginBottom: spacing.xs,
    },
    subtitle: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      textAlign: 'center',
      marginBottom: spacing.lg2,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.base,
      marginBottom: spacing.lg,
    },
    card: {
      width: '47%',
      backgroundColor: colors.bgSoftest,
      borderRadius: radius.lg,
      padding: spacing.lg,
      borderWidth: 1,
      borderColor: colors.divider,
    },
    iconWrap: {
      marginBottom: spacing.sm,
    },
    cardLabel: {
      fontSize: typography.base.fontSize,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 4,
    },
    cardDesc: {
      fontSize: typography.sm.fontSize,
      color: colors.textTertiary,
      lineHeight: 18,
    },
    customBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: spacing.base,
      borderRadius: radius.lg,
      backgroundColor: colors.bgTint,
      gap: spacing.sm,
    },
    customText: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      fontWeight: '500',
    },
  });
}
