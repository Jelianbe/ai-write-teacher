import { Component, ErrorInfo, ReactNode } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { logRenderError } from '@/services/error-logger';
import { colors, spacing, radius, typography } from '@/config/theme';
import { Icon } from '@/components/shared/Icon';

interface ErrorBoundaryProps {
  children: ReactNode;
  componentName?: string;
  onError?: (error: Error, info: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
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
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <View style={styles.content}>
            <Icon name="warning" size={spacing.huge} color={colors.dangerText} />
            <Text style={styles.errorTitle}>页面出错了</Text>
            <Text style={styles.errorMessage}>
              {this.state.error?.message || '未知错误'}
            </Text>
            <TouchableOpacity accessibilityRole="button"
              style={styles.retryButton}
              onPress={this.handleRetry}
              activeOpacity={0.7}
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

const styles = StyleSheet.create({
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