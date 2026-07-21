import { useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  Platform,
  StatusBar,
} from 'react-native';
import { useToastStore, type ToastItem, type ToastType } from '@/store/toast-store';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';

const MAX_VISIBLE = 3;

export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  const visible = toasts.slice(0, MAX_VISIBLE);
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  return (
    <View style={styles.container} pointerEvents="box-none">
      {visible.map((t) => (
        <ToastItemView key={t.id} toast={t} />
      ))}
    </View>
  );
}

function ToastItemView({ toast }: { toast: ToastItem }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const dismiss = useToastStore((s) => s.dismiss);
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const toastStyle = useMemo<Record<ToastType, { bg: string; border: string }>>(
    () => ({
      success: { bg: colors.success, border: colors.success },
      error: { bg: colors.danger, border: colors.danger },
      info: { bg: colors.brand, border: colors.brand },
      warning: { bg: colors.warning, border: colors.warning },
    }),
    [colors]
  );

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const style = toastStyle[toast.type];

  return (
    <Animated.View
      style={[
        styles.toast,
        { opacity: fadeAnim, backgroundColor: style.bg, borderColor: style.border },
      ]}
    >
      <Text style={styles.message} numberOfLines={3}>
        {toast.message}
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel="关闭提示"
        accessibilityHint="关闭此条提示信息"
        onPress={() => dismiss(toast.id)}
        hitSlop={{ top: 13, bottom: 13, left: 13, right: 13 }}
      >
        <Text style={styles.closeBtn}>×</Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const STATUS_BAR_HEIGHT = Platform.OS === 'android' ? StatusBar.currentHeight ?? 24 : 44;

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: {
      position: 'absolute',
      top: STATUS_BAR_HEIGHT + spacing.md,
      left: 0,
      right: 0,
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      zIndex: 9999,
      elevation: 9999,
    },
    toast: {
      flexDirection: 'row',
      alignItems: 'center',
      width: '100%',
      maxWidth: 480,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.base,
      borderRadius: radius.md,
      borderWidth: 1,
      ...shadows.cardElevated,
    },
    message: {
      flex: 1,
      fontSize: typography.base.fontSize,
      fontWeight: '500',
      color: colors.textOnBrand,
      lineHeight: typography.base.fontSize * 1.4,
    },
    closeBtn: {
      fontSize: typography.xl.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
      marginLeft: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
  });
}
