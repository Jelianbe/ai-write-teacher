import React, { Component } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { logRenderError } from '@/services/error-logger';

interface Props {
  children: React.ReactNode;
  componentName?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  showDetails: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null, showDetails: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, showDetails: false };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // 上报到错误日志系统
    logRenderError(this.props.componentName ?? 'UnknownComponent', error, {
      componentStack: errorInfo.componentStack,
    });
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, showDetails: false });
  };

  toggleDetails = () => {
    this.setState(prev => ({ showDetails: !prev.showDetails }));
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.container}>
          <Text style={styles.icon}>😵</Text>
          <Text style={styles.title}>出错了</Text>
          <Text style={styles.description}>
            {this.state.error?.message || '应用遇到了意外错误，请尝试重新操作'}
          </Text>

          {__DEV__ && (
            <TouchableOpacity style={styles.detailButton} onPress={this.toggleDetails}>
              <Text style={styles.detailButtonText}>
                {this.state.showDetails ? '隐藏详情' : '查看详情'}
              </Text>
            </TouchableOpacity>
          )}

          {__DEV__ && this.state.showDetails && this.state.error && (
            <ScrollView style={styles.detailsScroll}>
              <Text style={styles.detailsText}>
                {this.state.error.stack}
              </Text>
            </ScrollView>
          )}

          <TouchableOpacity style={styles.button} onPress={this.handleReset} activeOpacity={0.8}>
            <Text style={styles.buttonText}>重试</Text>
          </TouchableOpacity>
        </View>
      );
    }

    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    backgroundColor: '#f9f8fb',
  },
  icon: {
    fontSize: 48,
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  detailButton: {
    marginBottom: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: '#e5e7eb',
    borderRadius: 8,
  },
  detailButtonText: {
    fontSize: 13,
    color: '#4b5563',
  },
  detailsScroll: {
    maxHeight: 200,
    width: '100%',
    backgroundColor: '#1f2937',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  detailsText: {
    fontSize: 11,
    color: '#e5e7eb',
    fontFamily: 'monospace',
  },
  button: {
    backgroundColor: '#6366f1',
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#ffffff',
  },
});
