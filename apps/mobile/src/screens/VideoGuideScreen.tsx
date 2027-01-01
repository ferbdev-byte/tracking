import ScreenReveal from '../components/ui/ScreenReveal';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WebView } from 'react-native-webview';
import { PlayCircle } from 'lucide-react-native';
import { theme, UI_KIEU } from '../theme';
import { ScreenHeader, StateView } from '../components/ui';
import { hapticFeedback } from '../utils/haptics';
import { activeStep, clockLabel, lessonsFor, parsePlayerMessage, playerHtml, seekScript, WEB_URL } from '../accounting/videoGuide';

const c = theme.colors;
// Kiểu D · Vòng Ngọc (B270-3): steps and the other videos are mist rows with no outline (the step playing is the pale lime
// one, its number on a forest disc); the ground behind the video is the theme's forest band, not a colour of its own.
const KIEU_D = UI_KIEU === 'd';
const behindVideo = KIEU_D ? theme.hero.ground : '#0f172a';

/**
 * Kế toán › Video hướng dẫn (07/11/2026): the web's step-by-step videos, played from the web in a WebView (APK 1.0.6 has it).
 * The steps sit under the player; the one playing is highlighted and a tap jumps the video there. Opened from Kế toán.
 */
export default function VideoGuideScreen({ navigation, route }: any) {
  const [role, setRole] = useState<string | null>(route?.params?.role ?? null);
  useEffect(() => {
    if (role) return;
    AsyncStorage.getItem('user').then(raw => { try { const u = raw ? JSON.parse(raw) : null; if (u?.role) setRole(String(u.role).toUpperCase()); } catch {} }).catch(() => {});
  }, [role]);
  const lessons = lessonsFor(role);
  const [picked, setPicked] = useState<string | null>(route?.params?.lesson ?? null);
  const lesson = lessons.find(l => l.id === picked) ?? lessons[0];
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);
  const web = useRef<WebView>(null);
  const scroll = useRef<ScrollView>(null);
  const html = useMemo(() => (lesson ? playerHtml(lesson) : ''), [lesson?.id]);
  const playing = lesson ? activeStep(lesson.steps, time) : -1;

  const choose = (id: string) => { hapticFeedback.touch(); setPicked(id); setTime(0); setFailed(false); scroll.current?.scrollTo({ y: 0, animated: true }); };
  const jump = (at: number) => { hapticFeedback.touch(); setTime(at); web.current?.injectJavaScript(seekScript(at)); };

  return (
    <ScreenReveal><SafeAreaView style={s.container} edges={['left', 'right']}>
      <ScreenHeader guide="VideoGuide" title="Video hướng dẫn" subtitle={lessons.length ? `${lessons.length} video Kế toán` : undefined} onBack={() => navigation.goBack()} />
      <ScrollView ref={scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {!lesson ? (
          <StateView kind="noPermission" title="Chưa có video cho tài khoản này" message="Video hướng dẫn dành cho Kế toán và quản trị cấp cao." />
        ) : <>
          <Text style={s.lead}>Video quay trên web Kế toán, có phụ đề từng bước. Trên app, cùng việc đó nằm ở màn Kế toán (các thẻ màu). Mỗi video tốn khoảng 1–2 MB dữ liệu.</Text>
          <View style={s.player}>
            <WebView
              key={lesson.id}
              ref={web}
              originWhitelist={['*']}
              source={{ html, baseUrl: `${WEB_URL}/` }}
              onMessage={e => { const m = parsePlayerMessage(e.nativeEvent.data); if (m?.type === 'time') setTime(m.t); if (m?.type === 'error') setFailed(true); }}
              onError={() => setFailed(true)}
              javaScriptEnabled
              mediaPlaybackRequiresUserAction={false}
              allowsInlineMediaPlayback
              allowsFullscreenVideo
              setSupportMultipleWindows={false}
              style={s.web}
              accessibilityLabel={`Video: ${lesson.title}`}
            />
          </View>
          {failed ? <Text style={s.error} accessibilityRole="alert">Không tải được video. Kiểm tra mạng rồi thử lại; các bước vẫn đọc được bên dưới.</Text> : null}
          <Text style={s.title} accessibilityRole="header">{lesson.title}</Text>
          <Text style={s.hint}>{clockLabel(lesson.duration)} · {lesson.steps.length} bước · chạm một bước để tua tới đó</Text>
          <View style={s.steps}>
            {lesson.steps.map((st, i) => {
              const on = i === playing;
              return (
                <Pressable key={`${lesson.id}-${i}`} onPress={() => jump(st.at)} style={({ pressed }) => [s.step, on && s.stepOn, pressed && s.pressed]}
                  accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Bước ${i + 1}: ${st.text}. Tua tới ${clockLabel(st.at)}`}>
                  <View style={[s.no, on && s.noOn]}><Text style={[s.noText, on && s.noTextOn]}>{i + 1}</Text></View>
                  <Text style={s.stepText}>{st.text}</Text>
                  <Text style={s.time}>{clockLabel(st.at)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={s.result}><Text style={s.resultText}><Text style={s.resultStrong}>Kết quả: </Text>{lesson.result}</Text></View>

          <Text style={s.section} accessibilityRole="header">Video khác</Text>
          {lessons.filter(l => l.id !== lesson.id).map(l => (
            <Pressable key={l.id} onPress={() => choose(l.id)} style={({ pressed }) => [s.other, pressed && s.pressed]}
              accessibilityRole="button" accessibilityLabel={`Xem video ${l.title}, ${clockLabel(l.duration)}`}>
              <PlayCircle size={22} color={c.navy} />
              <View style={s.otherText}>
                <Text style={s.strong}>{l.title}</Text>
                <Text style={s.hint}>{clockLabel(l.duration)} · {l.steps.length} bước · {l.who === 'owner' ? 'Chủ' : 'Kế toán'}</Text>
              </View>
            </Pressable>
          ))}
        </>}
      </ScrollView>
    </SafeAreaView></ScreenReveal>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  lead: { ...theme.typography.dense, color: c.inkMuted },
  player: { width: '100%', aspectRatio: 16 / 10, borderRadius: theme.radius.card, overflow: 'hidden', backgroundColor: behindVideo },
  web: { flex: 1, backgroundColor: behindVideo },
  error: { ...theme.typography.bodyStrong, color: c.dangerText },
  title: { ...theme.typography.sectionTitle, color: c.ink },
  hint: { ...theme.typography.caption, color: c.inkMuted },
  strong: { ...theme.typography.bodyStrong, color: c.ink },
  steps: { gap: theme.spacing.xs },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.s3, minHeight: 48, padding: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  stepOn: { borderColor: c.navy, backgroundColor: c.navyTint },
  pressed: { opacity: 0.85 },
  // D: a round cell; on a mist row it takes the ground colour so it still shows
  no: { width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, alignItems: 'center', justifyContent: 'center', backgroundColor: KIEU_D ? c.canvas : c.navyTint },
  noOn: { backgroundColor: c.navy },
  noText: { ...theme.typography.captionBold, color: c.navy },
  noTextOn: { color: c.onNavy },
  stepText: { ...theme.typography.dense, color: c.ink, flex: 1 },
  time: { ...theme.typography.caption, color: c.inkSubtle, fontVariant: ['tabular-nums'], paddingTop: 2 },
  result: { padding: theme.spacing.s3, borderRadius: theme.radius.control, backgroundColor: c.successTint },
  resultText: { ...theme.typography.dense, color: c.successText },
  resultStrong: { ...theme.typography.captionBold, color: c.successText },
  section: { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  other: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, padding: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  otherText: { flex: 1, gap: 2 },
});
