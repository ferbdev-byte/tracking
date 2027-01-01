import React, { Component } from 'react';
import { Clipboard, ScrollView, Share, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from './ui/Button';
import { theme, UI_KIEU } from '../theme';
import { sendSupportReport } from '../screens/SupportModal';
import { runningUpdate } from '../services/UpdateService';

type Report = 'sending' | 'sent' | 'failed';
type Props = { name: string; children: React.ReactNode };
type State = { error: Error | null; componentStack: string; report: Report; copied: boolean };

const REPORT_TEXT: Record<Report, string> = {
  sending: 'Đang gửi lỗi cho bộ phận IT...',
  sent: 'Đã gửi lỗi cho bộ phận IT.',
  failed: 'Chưa gửi được lỗi cho bộ phận IT. Bấm Chép lỗi rồi nhắn cho IT.',
};

// One automatic report per distinct error per app run (the server allows 5 per 10 minutes); a failed send retries next time.
const reports = new Map<string, Promise<boolean>>();

const atLines = (text?: string | null) => (text || '').split('\n').map(line => line.trim()).filter(line => line.startsWith('at ')).slice(0, 6);

/** Shown on the card, copied by "Chép lỗi" and sent to IT: where, which JS runs, the error, 6 stack lines, 6 component lines. */
export function errorDetails(name: string, error: Error, componentStack: string): string {
  const { install, update } = runningUpdate();
  return [`Nơi lỗi: ${name} · Bản cài ${install} · ${update ? `Bản cập nhật ${update}` : 'Bản đi kèm APK'}`,
    `${error.name}: ${error.message}`, ...atLines(error.stack), '', ...atLines(componentStack)].join('\n');
}

/** A render error below shows this card instead of a blank app; "Thử lại" mounts the screen again with fresh state. */
export default class ScreenErrorBoundary extends Component<Props, State> {
  state: State = { error: null, componentStack: '', report: 'sending', copied: false };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error instanceof Error ? error : new Error(String(error)), report: 'sending', copied: false };
  }

  componentDidCatch(_error: unknown, info: React.ErrorInfo) {
    const shown = this.state.error;
    if (!shown) return;
    const componentStack = info.componentStack || '';
    this.setState({ componentStack });
    const key = `${this.props.name}|${shown.name}: ${shown.message}`;
    let sent = reports.get(key);
    if (!sent) {
      sent = sendSupportReport('BUG', `App tự gửi khi màn gặp lỗi.\n${errorDetails(this.props.name, shown, componentStack)}`.slice(0, 2000)).then(() => true, () => false);
      reports.set(key, sent);
    }
    void sent.then(ok => {
      if (!ok) reports.delete(key);
      if (this.state.error === shown) this.setState({ report: ok ? 'sent' : 'failed' });
    });
  }

  retry = () => this.setState({ error: null, componentStack: '', report: 'sending', copied: false });

  copy = () => {
    const { error, componentStack } = this.state;
    if (!error) return;
    const text = errorDetails(this.props.name, error, componentStack);
    // Clipboard is deprecated in core but still in the 1.0.7 binary; a throw here must not take down the error card itself.
    try { Clipboard.setString(text); this.setState({ copied: true }); } catch { void Share.share({ message: text }).catch(() => {}); }
  };

  render() {
    const { error, componentStack, report, copied } = this.state;
    if (!error) return this.props.children;
    return (
      <SafeAreaView style={s.screen}>
        <ScrollView contentContainerStyle={s.content}>
          <Text accessibilityRole="header" style={s.title}>Màn này gặp lỗi</Text>
          <Text style={s.body}>Bấm Thử lại để mở lại màn này. Dữ liệu đã lưu trên máy vẫn còn.</Text>
          <Text selectable style={s.detail}>{errorDetails(this.props.name, error, componentStack)}</Text>
          <Text accessibilityLiveRegion="polite" style={s.body}>{REPORT_TEXT[report]}</Text>
          <Button title="Thử lại" onPress={this.retry} pearl={UI_KIEU === 'd'} />
          <Button title="Chép lỗi" variant="secondary" onPress={this.copy} />
          {copied ? <Text accessibilityLiveRegion="polite" style={s.body}>Đã chép lỗi. Dán vào tin nhắn gửi IT.</Text> : null}
        </ScrollView>
      </SafeAreaView>
    );
  }
}

const c = theme.colors;
const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.canvas },
  content: { padding: theme.spacing.md, gap: theme.spacing.s3 },
  title: { ...theme.typography.routeTitle, color: c.dangerText },
  body: { ...theme.typography.body, color: c.inkMuted },
  detail: { ...theme.typography.mono, color: c.ink, backgroundColor: c.surfaceSunken, padding: theme.spacing.sm, borderRadius: theme.radius.control },
});
