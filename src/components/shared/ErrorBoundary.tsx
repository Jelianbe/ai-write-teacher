import { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { logRenderError } from '@/services/error-logger';
import { spacing, radius, typography, useThemeColors, type ThemeColors } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface ErrorBoundaryProps {
  children: ReactNode;
  componentName?: string;
  onError?: (error: Error, info: ErrorInfo) => void;
  /** 内部使用：由函数组件包装器通过 useThemeColors 注入 */
  colors: ThemeColors;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * ErrorBoundary 内部 Class 组件（不对外 export）
 * 保留原错误捕获行为：getDerivedStateFromError/componentDidCatch/componentDidUpdate 不动
 */
class ErrorBoundaryInner extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const name = this.props.componentName || 'Unknown';
    console.error(`[ErrorBoundary:${name}] Caught error:`, error.message, errorInfo);
    logRenderError(name, error);
    this.props.onError?.(error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.children !== this.props.children) {
      this.setState({ hasError: false, error: null });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    const styles = getStyles(this.props.colors);
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.content}>
            <Icon name="warning" size={spacing.huge} color={this.props.colors.dangerText} />
            <Text style={styles.errorTitle}>页面出错了</Text>
            <Text style={styles.errorMessage}>
              {this.state.error?.message || '未知错误'}
            </Text>
            <TouchableOpacity accessibilityRole="button"
              style={styles.retryButton}
              onPress={this.handleRetry}
              activeOpacity={0.7}
              hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
            >
              <Text style={styles.retryText}>重新加载</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    return this.props.children;
  }
}

/**
 * ErrorBoundary 函数组件包装器（对外 export）
 * 用 useThemeColors 获取 colors，通过 prop 传给 ErrorBoundaryInner
 * 对外 API 与原 Class 一致：children/componentName/onError
 */
export function ErrorBoundary(props: Omit<ErrorBoundaryProps, 'colors'>) {
  const { colors } = useThemeColors();
  return <ErrorBoundaryInner {...props} colors={colors} />;
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xxl - spacing.md,
  },
  content: {
    alignItems: 'center',
    gap: spacing.lg,
  },
  errorIcon: {
    fontSize: spacing.huge,
  },
  errorTitle: {
    fontSize: typography.xl.fontSize,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  errorMessage: {
    fontSize: typography.base.fontSize,
    color: colors.textTertiary,
    textAlign: 'center',
    maxWidth: '80%',
  },
  retryButton: {
    backgroundColor: colors.info,
    paddingHorizontal: spacing.xxxl - spacing.md,
    paddingVertical: spacing.base,
    borderRadius: radius.base,
    marginTop: spacing.md,
  },
  retryText: {
    fontSize: 15,
    fontWeight: '500',
    color: colors.textOnBrand,
  },
  });
}
