import { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
} from 'react-native';
import attitudeRhythm from '@/config/attitude-rhythm.json';
import type { AttitudeLevel } from '@/types/db';

interface AttitudeIndicatorProps {
  currentAttitude: AttitudeLevel;
  onSelect: (attitude: AttitudeLevel) => void;
}

const COLOR_MAP: Record<string, string> = {
  green: '#22c55e',
  yellow: '#f59e0b',
  red: '#ef4444',
};

const ATTITUDE_ORDER: AttitudeLevel[] = ['doubao', 'yuesheng', 'sensei'];

export function AttitudeIndicator({
  currentAttitude,
  onSelect,
}: AttitudeIndicatorProps) {
  const [isSheetVisible, setIsSheetVisible] = useState(false);

  const currentConfig = attitudeRhythm.attitudes[currentAttitude];
  const currentColor = COLOR_MAP[currentConfig?.color] ?? '#9ca3af';
  const currentLabel = currentConfig?.label ?? currentAttitude;

  const handleSelect = (attitude: AttitudeLevel) => {
    onSelect(attitude);
    setIsSheetVisible(false);
  };

  return (
    <>
      {/* 顶部指示器 */}
      <TouchableOpacity
        style={styles.indicator}
        onPress={() => setIsSheetVisible(true)}
        activeOpacity={0.7}
      >
        <View style={[styles.colorDot, { backgroundColor: currentColor }]} />
        <Text style={styles.indicatorLabel}>{currentLabel}</Text>
      </TouchableOpacity>

      {/* 底部浮层 */}
      <Modal
        visible={isSheetVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setIsSheetVisible(false)}
      >
        <Pressable
          style={styles.overlay}
          onPress={() => setIsSheetVisible(false)}
        >
          <Pressable
            style={styles.sheet}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={styles.sheetTitle}>选择态度档位</Text>
            {ATTITUDE_ORDER.map((attitude) => {
              const config = attitudeRhythm.attitudes[attitude];
              const color = COLOR_MAP[config?.color] ?? '#9ca3af';
              const isActive = attitude === currentAttitude;
              return (
                <TouchableOpacity
                  key={attitude}
                  style={[styles.option, isActive && styles.optionActive]}
                  onPress={() => handleSelect(attitude)}
                  activeOpacity={0.7}
                >
                  <View style={[styles.colorDot, { backgroundColor: color }]} />
                  <View style={styles.optionContent}>
                    <Text style={styles.optionLabel}>{config?.label}</Text>
                    <Text style={styles.optionDesc}>{config?.toneDescription}</Text>
                  </View>
                  {isActive && <Text style={styles.checkmark}>✓</Text>}
                </TouchableOpacity>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  indicator: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    gap: 6,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  indicatorLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 36,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1f2937',
    marginBottom: 16,
    textAlign: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginBottom: 8,
    backgroundColor: '#f9f8fb',
    gap: 12,
  },
  optionActive: {
    backgroundColor: '#eef2ff',
    borderWidth: 1,
    borderColor: '#6366f1',
  },
  optionContent: {
    flex: 1,
  },
  optionLabel: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1f2937',
    marginBottom: 2,
  },
  optionDesc: {
    fontSize: 13,
    color: '#6b7280',
  },
  checkmark: {
    fontSize: 18,
    color: '#6366f1',
    fontWeight: '600',
  },
});
