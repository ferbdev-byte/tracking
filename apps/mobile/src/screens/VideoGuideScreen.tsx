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
import { bloomLook as B } from '../theme/bloom';
import { T } from '../components/look/bloom';
import { DESK_H as H, plainBlock } from '../components/look/bloomDesk';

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
                  <Text style={[s.stepText, H && on && hs.on]}>{st.text}</Text>
                  <Text style={[s.time, H && on && hs.onMute]}>{clockLabel(st.at)}</Text>
                </Pressable>
              );
            })}
          </View>
          <View style={s.result}><Text style={s.resultText}><Text style={s.resultStrong}>Kết quả: </Text>{lesson.result}</Text></View>

          <Text style={s.section} accessibilityRole="header">Video khác</Text>
          {lessons.filter(l => l.id !== lesson.id).map(l => (
            <Pressable key={l.id} onPress={() => choose(l.id)} style={({ pressed }) => [s.other, pressed && s.pressed]}
              accessibilityRole="button" accessibilityLabel={`Xem video ${l.title}, ${clockLabel(l.duration)}`}>
              {H ? <View style={hs.play}><PlayCircle size={26} color={B.hue.violet.on} /></View> : <PlayCircle size={22} color={c.navy} />}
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

// Hướng H (B270-3o): the player is round 36; every step and every other video is a pane of glass 64 to 72 tall, the step
// playing turns the main violet with its number on a white disc; the result is a glass pane whose words only are green
const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: c.screenGround },
  content: { paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.xs, paddingBottom: 120, gap: theme.spacing.s3 },
  lead: H ? { ...T.body, color: B.mute } : { ...theme.typography.dense, color: c.inkMuted },
  player: { width: '100%', aspectRatio: 16 / 10, borderRadius: H ? 36 : theme.radius.card, overflow: 'hidden', backgroundColor: behindVideo },
  web: { flex: 1, backgroundColor: behindVideo },
  error: H ? { ...T.strong, color: B.bad } : { ...theme.typography.bodyStrong, color: c.dangerText },
  title: H ? { ...T.title, color: B.ink } : { ...theme.typography.sectionTitle, color: c.ink },
  hint: H ? { ...T.small, color: B.mute } : { ...theme.typography.caption, color: c.inkMuted },
  strong: H ? { ...T.strong, color: B.ink } : { ...theme.typography.bodyStrong, color: c.ink },
  steps: { gap: H ? 8 : theme.spacing.xs },
  step: H ? { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 64, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 28, ...plainBlock }
    : { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.s3, minHeight: 48, padding: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  stepOn: H ? { backgroundColor: B.hue.violet.bg } : { borderColor: c.navy, backgroundColor: c.navyTint },
  pressed: { opacity: 0.85 },
  // D: a round cell; on a mist row it takes the ground colour so it still shows
  no: H ? { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: B.tint }
    : { width: 28, height: 28, borderRadius: KIEU_D ? 14 : 10, alignItems: 'center', justifyContent: 'center', backgroundColor: KIEU_D ? c.canvas : c.navyTint },
  noOn: { backgroundColor: H ? B.hue.violet.on : c.navy },
  noText: H ? { ...T.strong, color: B.ink } : { ...theme.typography.captionBold, color: c.navy },
  noTextOn: { color: H ? B.hue.violet.bg : c.onNavy },
  stepText: H ? { ...T.body, color: B.ink, flex: 1 } : { ...theme.typography.dense, color: c.ink, flex: 1 },
  time: H ? { ...T.small, color: B.mute, fontVariant: ['tabular-nums'] } : { ...theme.typography.caption, color: c.inkSubtle, fontVariant: ['tabular-nums'], paddingTop: 2 },
  result: H ? { padding: 18, borderRadius: 28, ...plainBlock } : { padding: theme.spacing.s3, borderRadius: theme.radius.control, backgroundColor: c.successTint },
  resultText: H ? { ...T.body, color: B.good } : { ...theme.typography.dense, color: c.successText },
  resultStrong: H ? { ...T.strong, color: B.good } : { ...theme.typography.captionBold, color: c.successText },
  section: H ? { ...T.title, color: B.ink, marginTop: theme.spacing.sm } : { ...theme.typography.sectionTitle, color: c.ink, marginTop: theme.spacing.sm },
  other: H ? { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 28, ...plainBlock }
    : { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.s3, minHeight: 56, padding: theme.spacing.s3, borderRadius: theme.radius.control, borderWidth: KIEU_D ? 0 : 1, borderColor: c.line, backgroundColor: c.surface },
  otherText: { flex: 1, gap: 2 },
});
const hs = StyleSheet.create({
  on: { color: B.hue.violet.on },
  onMute: { color: B.hue.violet.mute },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: B.hue.violet.bg, alignItems: 'center', justifyContent: 'center' },
});
