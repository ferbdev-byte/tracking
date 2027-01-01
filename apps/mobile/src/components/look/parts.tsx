// B270-2 (đề xuất cho bộ dùng chung): the parts the worker's and the office's list and detail screens are built from (Việc,
// Nghỉ phép, Lương, Ngày công, Thông báo, Giấy tờ). One vocabulary for people who work in the sun with dirty hands: a fact
// to read at the top, numbers as filters, rows instead of stacked cards, one main key in reach of a thumb. The look is drawn
// here only, so the direction the owner chooses is applied in this file, not in seventeen screens.
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';
import { UI_HUONG } from '../../theme/uiHuong';
import { Button } from '../ui';
import { BloomCheer, BloomDock, BloomEntry, BloomFact, BloomHead, BloomKey, BloomLead, BloomPop, BloomStrip, BloomTile, BloomTiles } from './bloom';

// hướng H · Expressive (vòng 3, not chosen; theme/uiHuong.ts): the same parts, drawn by look/bloom
const H = UI_HUONG === 'h';

type Icon = React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

/** The fact at the top of a screen or a list, set large to be read at arm's length. `fill`: on a plate of the action colour. */
export function Lead({ top, word, sub, note, tone = 'plain', children, style }: {
  top?: string | null; word?: string | null; sub?: string | null; note?: string | null; tone?: 'plain' | 'bad' | 'quiet' | 'fill'; children?: React.ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const fill = tone === 'fill';
  if (H) return <BloomLead top={top} word={word} sub={sub} note={note} tone={tone} style={style}>{children}</BloomLead>;
  return (
    <View style={[s.lead, fill && s.leadFill, style]}>
      {top ? <Text style={[s.leadTop, fill && s.onFillMuted]}>{top}</Text> : null}
      {word ? <Text style={[s.leadWord, tone === 'bad' && s.bad, tone === 'quiet' && s.leadWordQuiet, fill && s.onFill]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{word}</Text> : null}
      {sub ? <Text style={[s.leadSub, fill && s.onFill]} accessibilityRole="header">{sub}</Text> : null}
      {note ? <Text style={[s.leadNote, fill && s.onFillMuted]}>{note}</Text> : null}
      {children}
    </View>
  );
}

/** The head of a group of rows. */
export function Head({ children, right }: { children: string; right?: React.ReactNode }) {
  if (H) return <BloomHead right={right}>{children}</BloomHead>;
  return <View style={s.head}><Text style={s.headText} accessibilityRole="header">{children}</Text>{right}</View>;
}

/** A filter drawn as a count to read from a step away: the number, then what it counts. `three`: three across, not two. `tab`: it switches the list below, not a filter of it. */
export function Tile({ n, label, on, alarm, three, tab, onPress, a11y }: { n: number | string; label: string; on: boolean; alarm?: boolean; three?: boolean; tab?: boolean; onPress: () => void; a11y: string }) {
  if (H) return <BloomTile n={n} label={label} on={on} alarm={alarm} three={three} tab={tab} onPress={onPress} a11y={a11y} />;
  return (
    <TouchableOpacity onPress={onPress} style={[s.tile, three && s.tile3, on && s.tileOn]} accessibilityRole={tab ? 'tab' : 'button'} accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={a11y}>
      <Text style={[s.tileNum, alarm && !on && s.bad, on && s.tileTextOn]}>{n}</Text>
      <Text style={[s.tileLabel, on && s.tileTextOn]}>{label}</Text>
    </TouchableOpacity>
  );
}
/** The row that holds tiles. */
export function Tiles({ children, a11y, tabs }: { children: React.ReactNode; a11y?: string; tabs?: boolean }) {
  if (H) return <BloomTiles a11y={a11y} tabs={tabs}>{children}</BloomTiles>;
  return <View style={s.tiles} accessibilityRole={tabs ? 'tablist' : undefined} accessibilityLabel={a11y}>{children}</View>;
}

/** One entry of a list that runs in time order: when it is at the left, what it is at the right. */
export function Entry({ when, whenSub, first, onPress, a11y, children }: { when: string; whenSub?: string | null; first?: boolean; onPress?: () => void; a11y?: string; children: React.ReactNode }) {
  if (H) return <BloomEntry when={when} whenSub={whenSub} first={first} onPress={onPress} a11y={a11y}>{children}</BloomEntry>;
  const body = (
    <>
      <View style={s.entryWhen}>
        <Text style={s.entryWhenText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{when}</Text>
        {whenSub ? <Text style={s.entryWhenSub}>{whenSub}</Text> : null}
      </View>
      <View style={s.entryBody}>{children}</View>
    </>
  );
  return onPress
    ? <TouchableOpacity onPress={onPress} style={[s.entry, !first && s.entryLine]} accessibilityRole="button" accessibilityLabel={a11y}>{body}</TouchableOpacity>
    : <View style={[s.entry, !first && s.entryLine]}>{body}</View>;
}

/** One line of state above a list (no network, waiting to send, refused by the server): what it is and what to do. */
export function Strip({ danger, icon: I, title, message, children }: { danger?: boolean; icon?: Icon; title: string; message?: string | null; children?: React.ReactNode }) {
  if (H) return <BloomStrip danger={danger} icon={I} title={title} message={message}>{children}</BloomStrip>;
  return (
    <View style={[s.strip, danger && s.stripDanger]} accessibilityRole={danger ? 'alert' : undefined}>
      {I ? <I size={22} color={danger ? c.dangerText : c.warningText} /> : null}
      <View style={s.stripWords}>
        <Text style={[s.stripTitle, danger && s.bad]}>{title}</Text>
        {message ? <Text style={s.stripText}>{message}</Text> : null}
        {children}
      </View>
    </View>
  );
}

/** A label and its value on one line of a ledger; the value is the heavier end. */
export function Fact({ label, value, note, tone, big, first }: { label: string; value: string; note?: string | null; tone?: 'good' | 'bad'; big?: boolean; first?: boolean }) {
  if (H) return <BloomFact label={label} value={value} note={note} tone={tone} big={big} first={first} />;
  return (
    <View style={[s.fact, !first && s.factLine]}>
      <View style={s.factRow}>
        <Text style={s.factLabel}>{label}</Text>
        <Text style={[big ? s.factValueBig : s.factValue, tone === 'good' && s.good, tone === 'bad' && s.bad]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{value}</Text>
      </View>
      {note ? <Text style={s.factNote}>{note}</Text> : null}
    </View>
  );
}

/** A main action: its label in words, 64 px tall, as wide as its row. `plain` is the second key, `bad` the one that refuses. */
export function BigKey({ label, onPress, icon: I, tone = 'main', loading, disabled, a11y, hint, style }: {
  label: string; onPress: () => void; icon?: Icon; tone?: 'main' | 'plain' | 'bad'; loading?: boolean; disabled?: boolean; a11y?: string; hint?: string; style?: StyleProp<ViewStyle>;
}) {
  if (H) return <BloomKey big label={label} onPress={onPress} icon={I} tone={tone} loading={loading} disabled={disabled} a11y={a11y} hint={hint} style={style} />;
  return (
    <Button title={label} size="lg" variant={tone === 'main' ? 'primary' : tone === 'bad' ? 'danger' : 'secondary'} onPress={onPress} loading={loading} disabled={disabled}
      icon={I ? <I size={22} color={tone === 'plain' ? c.ink : c.onNavy} strokeWidth={2.4} /> : undefined} accessibilityLabel={a11y} accessibilityHint={hint} style={[s.key, style]} />
  );
}

/** Bottom padding a scroll needs so its last line clears a Dock holding one key. */
export const DOCK_ROOM = 124;
/** The block pinned to the bottom edge for the screen's main keys, clear of the phone's gesture bar. */
export function Dock({ children, a11y }: { children: React.ReactNode; a11y?: string }) {
  const insets = useSafeAreaInsets();
  if (H) return <BloomDock a11y={a11y}>{children}</BloomDock>;
  return <View style={[s.dock, { paddingBottom: Math.max(insets.bottom, theme.spacing.s3) }]} accessibilityLabel={a11y}>{children}</View>;
}

/** The seconds of a countdown (key it by the second): in hướng H each lands with a bounce, else it is drawn as it is. */
export function Pop({ children }: { children: React.ReactNode }) {
  return H ? <BloomPop>{children}</BloomPop> : <>{children}</>;
}
/** The mark of a finished job: in hướng H it lands with shapes flying out from behind it, else it is drawn as it is. */
export function Cheer({ children }: { children: React.ReactNode }) {
  return H ? <BloomCheer>{children}</BloomCheer> : <>{children}</>;
}

const c = theme.colors;
const s = StyleSheet.create({
  bad: { color: c.dangerText },
  good: { color: c.successText },
  lead: { gap: theme.spacing.sm, paddingTop: theme.spacing.sm },
  leadFill: { padding: theme.spacing.xl, borderRadius: theme.radius.card, backgroundColor: theme.hero.ground },
  leadTop: { ...theme.typography.caption, color: c.inkMuted },
  leadWord: { ...theme.typography.pageTitle, color: c.ink },
  leadWordQuiet: { ...theme.typography.bodyStrong, color: c.inkMuted },
  leadSub: { ...theme.typography.h1, color: c.ink },
  leadNote: { ...theme.typography.body, color: c.inkMuted },
  onFill: { color: theme.hero.ink },
  onFillMuted: { color: theme.hero.inkMuted },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  headText: { ...theme.typography.sectionTitle, color: c.ink, flexShrink: 1 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  tile: { flexGrow: 1, flexBasis: '40%', minHeight: 84, paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.s3, borderRadius: theme.radius.tile, backgroundColor: c.surface, justifyContent: 'center' },
  tile3: { flexBasis: '28%', paddingHorizontal: theme.spacing.s3 },
  tileOn: { backgroundColor: c.navy },
  tileNum: { ...theme.typography.figureLg, color: c.ink },
  tileLabel: { ...theme.typography.caption, color: c.inkMuted },
  tileTextOn: { color: c.onNavy },
  entry: { flexDirection: 'row', gap: theme.spacing.s3, paddingVertical: theme.spacing.md },
  entryLine: { borderTopWidth: 1, borderTopColor: c.line },
  entryWhen: { width: 72 },
  entryWhenText: { ...theme.typography.figure, color: c.ink },
  entryWhenSub: { ...theme.typography.caption, color: c.inkMuted },
  entryBody: { flex: 1, gap: theme.spacing.xs },
  strip: { flexDirection: 'row', gap: theme.spacing.s3, padding: theme.spacing.md, borderRadius: theme.radius.tile, backgroundColor: c.warningTint },
  stripDanger: { backgroundColor: c.dangerTint },
  stripWords: { flex: 1, gap: theme.spacing.xs },
  stripTitle: { ...theme.typography.bodyStrong, color: c.warningText },
  stripText: { ...theme.typography.caption, color: c.ink },
  fact: { paddingVertical: theme.spacing.s3, gap: theme.spacing.xxs },
  factLine: { borderTopWidth: 1, borderTopColor: c.line },
  factRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.spacing.s3 },
  factLabel: { ...theme.typography.body, color: c.inkMuted, flexShrink: 1 },
  factValue: { ...theme.typography.amount, color: c.ink, flexShrink: 0, maxWidth: '62%', textAlign: 'right' },
  factValueBig: { ...theme.typography.figure, color: c.ink, flexShrink: 0, maxWidth: '62%', textAlign: 'right' },
  factNote: { ...theme.typography.caption, color: c.inkMuted },
  key: { minHeight: 64 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: theme.spacing.md, paddingTop: theme.spacing.s3, gap: theme.spacing.sm, backgroundColor: c.canvas, borderTopWidth: 1, borderTopColor: c.line },
});
