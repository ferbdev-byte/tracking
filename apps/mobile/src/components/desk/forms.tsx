// Form pieces for the screens of kế toán, quản lý and Tôi (B270-3), built on components/desk (the shared kit, kept by
// B270): a labelled field, one choice out of a few as keys, the page of a role that may not use a screen, and the
// could-not-load notice with its retry key. Only what two screens or more draw the same way lives here.
import React from 'react';
import { StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type TextStyle } from 'react-native';
import { Block, Key, Note, Page, look, tx } from './desk';

/** A labelled input: the label in words above, the field 64 px tall; `big` is the amount of a money form. */
export function Field({ label, big, unit, style, inputRef, ...input }: Omit<TextInputProps, 'style'> & {
  label: string; big?: boolean; unit?: string | null; style?: StyleProp<TextStyle>; inputRef?: React.Ref<TextInput>;
}) {
  return (
    <View style={s.field}>
      <Text style={tx.label}>{label}</Text>
      <View style={s.row}>
        <TextInput ref={inputRef} placeholderTextColor={look.mute} {...input} style={[big ? tx.inputBig : tx.input, s.grow, style]} />
        {unit ? <Text style={tx.amount}>{unit}</Text> : null}
      </View>
    </View>
  );
}

/** One choice out of two to four, as keys side by side (they wrap when the words are long); the chosen one is filled. */
export function Pick<T extends string>({ value, options, onChange, label, small }: {
  value: T; options: [T, string][]; onChange: (v: T) => void; label: string; small?: boolean;
}) {
  return (
    <View style={s.pick} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map(([v, text]) => <Key key={v} role="radio" on={v === value} small={small} label={text} onPress={() => onChange(v)} style={small ? s.pickSmall : s.pickKey} />)}
    </View>
  );
}

/** A screen the signed-in role may not use: the reason, and the way back as the one key. */
export function Denied({ title, head, text, onBack }: { title: string; head: string; text: string; onBack: () => void }) {
  return (
    <Page title={title} onBack={onBack} deck={<Key big tone="main" label="Quay lại" onPress={onBack} />}>
      <Block><Note tone="bad" title={head} text={text} /></Block>
    </Page>
  );
}

/** Could not load: what failed, and the key to try again. */
export function Failed({ text, onRetry, label = 'Thử lại' }: { text: string; onRetry?: () => void; label?: string }) {
  return (
    <Block>
      <Note tone="bad" text={text} />
      {onRetry ? <Key label={label} onPress={onRetry} /> : null}
    </Block>
  );
}

const s = StyleSheet.create({
  field: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1, minWidth: 0 },
  pick: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pickKey: { flexGrow: 1, flexBasis: '40%' },
  pickSmall: { flexGrow: 1, minWidth: 72 },
});
