import { useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Text,
  Animated,
  StyleSheet,
  Dimensions,
  TouchableOpacity,
} from 'react-native';
import { spacing, radius, typography, shadows, useThemeColors, type ThemeColors } from '@/config/theme';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

interface Particle {
  id: number;
  x: Animated.Value;
  y: Animated.Value;
  scale: Animated.Value;
  opacity: Animated.Value;
  rotate: Animated.Value;
  color: string;
  size: number;
  shape: 'circle' | 'square' | 'diamond';
}

interface MilestoneCelebrationProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
}

const SHAPES: Array<'circle' | 'square' | 'diamond'> = ['circle', 'square', 'diamond'];

function createParticles(count: number, colors: string[]): Particle[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: new Animated.Value(SCREEN_W / 2),
    y: new Animated.Value(SCREEN_H / 2),
    scale: new Animated.Value(0),
    opacity: new Animated.Value(1),
    rotate: new Animated.Value(0),
    color: colors[Math.floor(Math.random() * colors.length)],
    size: 6 + Math.random() * 10,
    shape: SHAPES[Math.floor(Math.random() * SHAPES.length)],
  }));
}

export function MilestoneCelebration({
  visible,
  onClose,
  title = '🎉 完成首次诊断！',
  subtitle = '你已经迈出了写作提升的第一步',
}: MilestoneCelebrationProps) {
  const { colors } = useThemeColors();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const particleColors = useMemo(
    () => [colors.brand, colors.success, colors.warning, colors.danger, colors.info, colors.phase.P4_REVIEW],
    [colors]
  );
  const particlesRef = useRef<Particle[]>([]);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  const animate = useCallback(() => {
    particlesRef.current = createParticles(40, particleColors);

    // 淡入背景
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // 内容缩放
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 6,
      tension: 100,
      useNativeDriver: true,
    }).start();

    // 粒子爆炸动画
    particlesRef.current.forEach((p) => {
      const angle = Math.random() * Math.PI * 2;
      const distance = 100 + Math.random() * 250;
      const destX = SCREEN_W / 2 + Math.cos(angle) * distance;
      const destY = SCREEN_H / 2 + Math.sin(angle) * distance;

      Animated.parallel([
        Animated.timing(p.x, {
          toValue: destX,
          duration: 800 + Math.random() * 600,
          useNativeDriver: true,
        }),
        Animated.timing(p.y, {
          toValue: destY,
          duration: 800 + Math.random() * 600,
          useNativeDriver: true,
        }),
        Animated.timing(p.scale, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(p.rotate, {
          toValue: Math.random() * 720 - 360,
          duration: 1000 + Math.random() * 500,
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.delay(600 + Math.random() * 400),
          Animated.timing(p.opacity, {
            toValue: 0,
            duration: 400,
            useNativeDriver: true,
          }),
        ]),
      ]).start();
    });

    // 自动关闭
    setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }).start(() => onClose());
    }, 2800);
  }, [fadeAnim, scaleAnim, onClose, particleColors]);

  useEffect(() => {
    if (visible) {
      animate();
    }
  }, [visible, animate]);

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, { opacity: fadeAnim }]}>
      {particlesRef.current.map((p) => (
        <Animated.View
          key={p.id}
          style={[
            styles.particle,
            {
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              borderRadius: p.shape === 'circle' ? p.size / 2 : p.shape === 'diamond' ? 2 : 0,
              transform: [
                { translateX: p.x },
                { translateY: p.y },
                { scale: p.scale },
                { rotate: p.rotate.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] }) },
              ],
              opacity: p.opacity,
            },
          ]}
        />
      ))}

      <Animated.View style={[styles.content, { transform: [{ scale: scaleAnim }] }]}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>
        <TouchableOpacity accessibilityRole="button"
          accessibilityLabel="继续"
          accessibilityHint="关闭庆祝动画继续写作"
          style={styles.continueBtn}
          onPress={onClose}
          hitSlop={{ top: 2, bottom: 2, left: 0, right: 0 }}
        >
          <Text style={styles.continueText}>继续</Text>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}

function getStyles(colors: ThemeColors) {
  return StyleSheet.create({
    overlay: {
      ...StyleSheet.absoluteFill,
      backgroundColor: colors.overlayStronger,
      justifyContent: 'center',
      alignItems: 'center',
      zIndex: 999,
    },
    particle: {
      position: 'absolute',
      top: 0,
      left: 0,
    },
    content: {
      alignItems: 'center',
      padding: spacing.xxl,
      backgroundColor: colors.bgApp,
      borderRadius: radius.xxl,
      ...shadows.celebration,
    },
    title: {
      fontSize: typography.title.fontSize,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: spacing.md,
    },
    subtitle: {
      fontSize: typography.base.fontSize,
      color: colors.textSecondary,
      marginBottom: spacing.lg2,
      textAlign: 'center',
    },
    continueBtn: {
      paddingHorizontal: spacing.xxl,
      paddingVertical: spacing.base,
      backgroundColor: colors.brand,
      borderRadius: radius.xl,
    },
    continueText: {
      fontSize: typography.lg.fontSize,
      fontWeight: '600',
      color: colors.textOnBrand,
    },
  });
}
