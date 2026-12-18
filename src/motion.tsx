import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import type { GestureResponderEvent, NativeScrollEvent, NativeSyntheticEvent, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useTheme } from './theme';

export const motion = {
  duration: { fast: 140, normal: 260, slow: 380, launch: 420 },
  ease: Easing.out(Easing.cubic),
  spring: { tension: 240, friction: 20, useNativeDriver: true },
  liquidSpring: { tension: 210, friction: 22, useNativeDriver: true },
} as const;

let reducedMotionCached = false;
let reducedMotionInitialized = false;
const reducedMotionListeners = new Set<() => void>();

function initReducedMotion() {
  if (reducedMotionInitialized) return;
  reducedMotionInitialized = true;
  void AccessibilityInfo.isReduceMotionEnabled().then(value => {
    if (reducedMotionCached !== value) {
      reducedMotionCached = value;
      reducedMotionListeners.forEach(listener => listener());
    }
  }).catch(() => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
    if (reducedMotionCached !== value) {
      reducedMotionCached = value;
      reducedMotionListeners.forEach(listener => listener());
    }
  });
}

function subscribeReducedMotion(listener: () => void) {
  initReducedMotion();
  reducedMotionListeners.add(listener);
  return () => { reducedMotionListeners.delete(listener); };
}

function getReducedMotionSnapshot() {
  return reducedMotionCached;
}

export function useReduceMotion() {
  return useSyncExternalStore(subscribeReducedMotion, getReducedMotionSnapshot, getReducedMotionSnapshot);
}

export function FadeSlide({ children, delay = 0, offset = 12, duration = motion.duration.normal, style }: {
  children: ReactNode; delay?: number; offset?: number; duration?: number; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [translateY] = useState(() => new Animated.Value(reduced ? 0 : offset));
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0.985));

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return;
    }
    opacity.setValue(0);
    translateY.setValue(offset);
    scale.setValue(0.985);
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, easing: motion.ease, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, ...motion.liquidSpring }),
      Animated.timing(scale, { toValue: 1, duration, delay, easing: motion.ease, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, duration, offset, opacity, reduced, scale, translateY]);

  return <Animated.View style={[style, { opacity, transform: [{ translateY }, { scale }] }]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({
  children, style, scaleTo = 0.96, opacityTo = 0.88, disabled, onPressIn, onPressOut, ...props
}: Omit<PressableProps, 'style'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  opacityTo?: number;
}) {
  const reduced = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));

  function pressIn(event: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) {
    onPressIn?.(event);
    if (disabled) return;
    if (reduced) {
      opacity.setValue(opacityTo);
      return;
    }
    Animated.parallel([
      Animated.timing(scale, { toValue: scaleTo, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: opacityTo, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
    ]).start();
  }

  function pressOut(event: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) {
    onPressOut?.(event);
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, ...motion.spring }),
      Animated.timing(opacity, { toValue: 1, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
    ]).start();
  }

  return <AnimatedPressable {...props} disabled={disabled} onPressIn={pressIn} onPressOut={pressOut}
    style={[style, { opacity, transform: [{ scale }] }]}>
    {children}
  </AnimatedPressable>;
}

export function AnimatedProgress({ percent, style }: { percent: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReduceMotion();
  const ratio = Math.max(0, Math.min(100, percent)) / 100;
  const [scaleX] = useState(() => new Animated.Value(reduced ? ratio : 0));

  useEffect(() => {
    if (reduced) {
      scaleX.setValue(ratio);
      return;
    }
    const anim = Animated.timing(scaleX, {
      toValue: ratio,
      duration: motion.duration.slow,
      easing: motion.ease,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [ratio, reduced, scaleX]);

  return <Animated.View style={[style, { width: '100%', transformOrigin: 'left center', transform: [{ scaleX }] }]} />;
}

export function AnimatedBar({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReduceMotion();
  const [scaleY] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      scaleY.setValue(1);
      return;
    }
    scaleY.setValue(0);
    const anim = Animated.timing(scaleY, {
      toValue: 1,
      duration: motion.duration.slow,
      easing: motion.ease,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [height, reduced, scaleY]);

  return <Animated.View style={[style, { height, transformOrigin: 'bottom center', transform: [{ scaleY }] }]} />;
}

export function TabPane({ active, mounted, children }: { active: boolean; mounted: boolean; children: ReactNode }) {
  const reduced = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateY] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!active || !mounted) return;
    if (reduced) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    opacity.setValue(0.86);
    translateY.setValue(6);
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 160, easing: motion.ease, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, ...motion.liquidSpring }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [active, mounted, opacity, reduced, translateY]);

  if (!mounted) return null;
  return <Animated.View style={[tabPaneStyles.pane, !active && tabPaneStyles.hidden, { opacity, transform: [{ translateY }] }]}>
    {children}
  </Animated.View>;
}

const tabPaneStyles = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
});

export function CatPawRefreshScrollView({
  refreshing,
  onRefresh,
  contentContainerStyle,
  children,
}: {
  refreshing: boolean;
  onRefresh: () => void;
  contentContainerStyle?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const { palette } = useTheme();
  const reduced = useReduceMotion();
  const scrollYRef = useRef(0);
  const startYRef = useRef<number | null>(null);
  const pullDistanceRef = useRef(0);
  const [pullPhase, setPullPhase] = useState<'idle' | 'pull' | 'ready' | 'done'>('idle');
  const [pullHeight, setPullHeight] = useState(0);
  const [prevRefreshing, setPrevRefreshing] = useState(refreshing);

  if (prevRefreshing !== refreshing) {
    setPrevRefreshing(refreshing);
    if (prevRefreshing && !refreshing) {
      setPullPhase('done');
      setPullHeight(0);
    }
  }

  const [wave] = useState(() => new Animated.Value(0));
  const [spark] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (pullPhase !== 'done') return undefined;
    const timer = setTimeout(() => setPullPhase('idle'), 600);
    return () => clearTimeout(timer);
  }, [pullPhase]);

  useEffect(() => {
    if (!refreshing || reduced) {
      wave.stopAnimation();
      wave.setValue(0);
      spark.stopAnimation();
      spark.setValue(0);
      return;
    }
    const waveLoop = Animated.loop(Animated.sequence([
      Animated.timing(wave, { toValue: -1, duration: 240, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(wave, { toValue: 1, duration: 320, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(wave, { toValue: -0.6, duration: 260, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(wave, { toValue: 0, duration: 220, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const sparkLoop = Animated.loop(Animated.sequence([
      Animated.timing(spark, { toValue: 1, duration: 480, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(spark, { toValue: 0, duration: 480, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    waveLoop.start();
    sparkLoop.start();
    return () => {
      waveLoop.stop();
      sparkLoop.stop();
      wave.setValue(0);
      spark.setValue(0);
    };
  }, [reduced, refreshing, spark, wave]);

  const threshold = 64;
  const displayHeight = refreshing ? 76 : pullPhase === 'done' ? 56 : pullHeight;
  const pawVisible = refreshing || displayHeight > 4 || pullPhase === 'done';

  function handleScroll(event: NativeSyntheticEvent<NativeScrollEvent>) {
    scrollYRef.current = event.nativeEvent.contentOffset.y;
  }

  function handleTouchStart(event: GestureResponderEvent) {
    if (refreshing) return;
    if (scrollYRef.current <= 2) {
      startYRef.current = event.nativeEvent.pageY;
      pullDistanceRef.current = 0;
    } else {
      startYRef.current = null;
    }
  }

  function handleTouchMove(event: GestureResponderEvent) {
    if (refreshing || startYRef.current === null) return;
    if (scrollYRef.current > 2) {
      startYRef.current = null;
      if (pullHeight > 0) {
        setPullHeight(0);
        setPullPhase('idle');
      }
      return;
    }
    const dy = event.nativeEvent.pageY - startYRef.current;
    if (dy > 8) {
      const damped = Math.min(86, Math.round(dy * 0.48));
      pullDistanceRef.current = damped;
      setPullHeight(damped);
      setPullPhase(damped >= threshold ? 'ready' : 'pull');
    } else if (pullHeight > 0) {
      pullDistanceRef.current = 0;
      setPullHeight(0);
      setPullPhase('idle');
    }
  }

  function handleTouchEnd() {
    if (refreshing || startYRef.current === null) return;
    const pulled = pullDistanceRef.current;
    startYRef.current = null;
    pullDistanceRef.current = 0;
    if (pulled >= threshold) {
      setPullHeight(76);
      setPullPhase('idle');
      onRefresh();
    } else {
      setPullHeight(0);
      setPullPhase('idle');
    }
  }

  const pawRotate = wave.interpolate({ inputRange: [-1, 1], outputRange: ['-12deg', '12deg'] });
  const pawDrop = refreshing ? 0 : Math.max(-24, Math.min(0, displayHeight - 54));
  const sparkOpacity = spark.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.9] });
  const sparkLift = spark.interpolate({ inputRange: [0, 1], outputRange: [2, -8] });

  const statusText = refreshing
    ? 'Đang đồng bộ…'
    : pullPhase === 'done'
      ? 'Đã cập nhật ✓'
      : pullPhase === 'ready'
        ? 'Thả để làm mới'
        : 'Kéo để làm mới';

  return <View style={{ flex: 1 }}>
    {pawVisible && (
      <View pointerEvents="none" style={[pawStyles.container, { height: Math.max(44, displayHeight) }]}>
        <View style={pawStyles.stage}>
          <Animated.View style={[pawStyles.spark, pawStyles.sparkLeft, {
            backgroundColor: palette.accent, opacity: refreshing ? sparkOpacity : 0,
            transform: [{ translateY: sparkLift }],
          }]} />
          <Animated.View style={[pawStyles.arm, {
            borderColor: palette.accent,
            transform: [{ translateY: pawDrop }, { rotate: pawRotate }],
          }]}>
            <View style={[pawStyles.toe, pawStyles.t1, { backgroundColor: palette.accent }]} />
            <View style={[pawStyles.toe, pawStyles.t2, { backgroundColor: palette.accent }]} />
            <View style={[pawStyles.toe, pawStyles.t3, { backgroundColor: palette.accent }]} />
            <View style={[pawStyles.toe, pawStyles.t4, { backgroundColor: palette.accent }]} />
            <View style={[pawStyles.mainPad, { backgroundColor: palette.accent }]} />
          </Animated.View>
          <Animated.View style={[pawStyles.spark, pawStyles.sparkRight, {
            backgroundColor: palette.accent, opacity: refreshing ? sparkOpacity : 0,
            transform: [{ translateY: sparkLift }],
          }]} />
        </View>
        <Text style={[pawStyles.label, { color: palette.accent }]}>{statusText}</Text>
      </View>
    )}
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={contentContainerStyle}
      scrollEventThrottle={16}
      onScroll={handleScroll}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      bounces
    >
      {children}
    </ScrollView>
  </View>;
}

const pawStyles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden', paddingBottom: 4, gap: 3 },
  stage: { width: 84, height: 46, alignItems: 'center', justifyContent: 'flex-start', overflow: 'hidden', position: 'relative' },
  arm: {
    width: 36, height: 44, backgroundColor: '#FFFFFF',
    borderWidth: 2, borderTopWidth: 0, borderBottomLeftRadius: 19, borderBottomRightRadius: 19,
    position: 'relative',
  },
  mainPad: {
    position: 'absolute', bottom: 6, left: 9, width: 14, height: 10, borderRadius: 7, opacity: 0.9,
  },
  toe: { position: 'absolute', width: 5, height: 6, borderRadius: 3, opacity: 0.85 },
  t1: { bottom: 16, left: 4, transform: [{ rotate: '-20deg' }] },
  t2: { bottom: 20, left: 10, transform: [{ rotate: '-6deg' }] },
  t3: { bottom: 20, right: 10, transform: [{ rotate: '6deg' }] },
  t4: { bottom: 16, right: 4, transform: [{ rotate: '20deg' }] },
  spark: { position: 'absolute', bottom: 8, width: 6, height: 6, borderRadius: 3 },
  sparkLeft: { left: 10 },
  sparkRight: { right: 10 },
  label: { fontSize: 11, fontWeight: '700' },
});

export function LiquidBackdrop() {
  const { palette } = useTheme();
  return <View pointerEvents="none" style={[backdropStyles.root, { backgroundColor: palette.paper }]}>
    <View style={[backdropStyles.topWash, { backgroundColor: palette.skyTop }]} />
    <View style={[backdropStyles.midWash, { backgroundColor: palette.skyMid }]} />
    <View style={[backdropStyles.cloudBigLeft, { backgroundColor: palette.cloudColor }]} />
    <View style={[backdropStyles.cloudMidLeft, { backgroundColor: palette.cloudColor }]} />
    <View style={[backdropStyles.cloudBigRight, { backgroundColor: palette.cloudColor }]} />
    <View style={[backdropStyles.cloudMidRight, { backgroundColor: palette.cloudColor }]} />
    <View style={[backdropStyles.cloudCenter, { backgroundColor: palette.cloudColor }]} />
    <View style={[backdropStyles.bottomGlow, { backgroundColor: palette.skyBottom }]} />
  </View>;
}

const backdropStyles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden', zIndex: 0 },
  topWash: { position: 'absolute', top: -80, left: -40, right: -40, height: 260, borderBottomLeftRadius: 180, borderBottomRightRadius: 180, opacity: 0.72 },
  midWash: { position: 'absolute', top: 110, left: -60, right: -60, height: 220, borderRadius: 160, opacity: 0.55 },
  cloudBigLeft: { position: 'absolute', top: 68, left: -42, width: 170, height: 110, borderRadius: 85, opacity: 0.78 },
  cloudMidLeft: { position: 'absolute', top: 96, left: 68, width: 120, height: 84, borderRadius: 60, opacity: 0.72 },
  cloudBigRight: { position: 'absolute', top: 52, right: -48, width: 185, height: 118, borderRadius: 90, opacity: 0.80 },
  cloudMidRight: { position: 'absolute', top: 88, right: 74, width: 116, height: 78, borderRadius: 58, opacity: 0.68 },
  cloudCenter: { position: 'absolute', top: 118, left: '34%', width: 150, height: 74, borderRadius: 50, opacity: 0.48 },
  bottomGlow: { position: 'absolute', bottom: -90, left: -50, right: -50, height: 220, borderTopLeftRadius: 180, borderTopRightRadius: 180, opacity: 0.62 },
});

export function LaunchScreen({ label, delayMs = 0 }: { label: string; delayMs?: number }) {
  const { palette, pillSurface } = useTheme();
  const reduced = useReduceMotion();
  const [visible, setVisible] = useState(delayMs === 0);
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0.94));
  const [pulse] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    if (delayMs <= 0) return;
    const timer = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(timer);
  }, [delayMs]);

  useEffect(() => {
    if (!visible) return;
    if (reduced) {
      opacity.setValue(1);
      scale.setValue(1);
      pulse.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: motion.duration.normal, easing: motion.ease, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, ...motion.liquidSpring }),
    ]).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity, pulse, reduced, scale, visible]);

  return <View style={[launchStyles.backdrop, { backgroundColor: palette.paper }]}>
    <LiquidBackdrop />
    {visible && <Animated.View style={[launchStyles.center, { opacity, transform: [{ scale }] }]}>
      <View style={[launchStyles.logoFrame, pillSurface, { borderRadius: 26 }]}>
        <Image source={require('../assets/icon.png')} style={launchStyles.logo} accessibilityLabel="Chi tiêu gia đình" />
      </View>
      <Text style={[launchStyles.title, { color: palette.ink }]}>Chi tiêu gia đình</Text>
      <Animated.Text style={[launchStyles.subtitle, { opacity: pulse, color: palette.muted }]}>{label}</Animated.Text>
    </Animated.View>}
  </View>;
}

const launchStyles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: '#FFF8FA', alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  center: { alignItems: 'center', gap: 14, zIndex: 1 },
  logoFrame: {
    width: 88, height: 88, borderRadius: 26, backgroundColor: Platform.OS === 'android' ? '#FFFFFF' : 'rgba(255, 255, 255, 0.94)',
    borderWidth: 1, borderColor: 'rgba(244, 107, 146, 0.18)',
    alignItems: 'center', justifyContent: 'center', padding: 8,
    ...(Platform.select({
      ios: { shadowColor: '#D95B82', shadowOpacity: 0.14, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 4 },
      default: { boxShadow: '0 10px 28px rgba(217, 91, 130, 0.12), inset 0 1.5px 1px rgba(255, 255, 255, 0.96)' },
    }) ?? {}),
  },
  logo: { width: 70, height: 70, borderRadius: 18 },
  title: { fontSize: 24, fontWeight: '700', color: '#2D2228', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, color: '#8A7580', fontWeight: '500' },
});
