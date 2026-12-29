import { Ionicons } from "@expo/vector-icons";
import { forwardRef, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, type ScrollViewInstance, type TextInputInstance } from "react-native";

import type { Filter } from "@/domain/types";
import { fonts, useTheme } from "@/ui/theme";

interface Props {
  readonly filter: Filter;
  readonly onChangeText: (text: string) => void;
  readonly onRemoveTag: (tag: string) => void;
  /** Backspace in an empty field. */
  readonly onBackspaceEmpty: () => void;
  readonly onClear: () => void;
  readonly onFocus?: () => void;
  readonly onBlur?: () => void;
}

/** The bottom search field: picked tags sit inside it as chips with an ×, then typed words. */
export const SearchField = forwardRef<TextInputInstance, Props>(function SearchField(
  { filter, onChangeText, onRemoveTag, onBackspaceEmpty, onClear, onFocus, onBlur },
  ref,
) {
  const c = useTheme();
  const scroller = useRef<ScrollViewInstance>(null);
  // While typing, keep the cursor in view; otherwise show the picked tags from the start.
  const focused = useRef(false);
  // Tag chips show their × only while typing, when the pencil and mic make way and there is room.
  const [editing, setEditing] = useState(false);
  const hasContent = filter.tags.length > 0 || filter.text !== "";
  return (
    <View style={[styles.field, { backgroundColor: c.surface, borderColor: c.border }]}>
      <ScrollView
        ref={scroller}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        onContentSizeChange={() => {
          if (focused.current) scroller.current?.scrollToEnd({ animated: false });
          else scroller.current?.scrollTo({ x: 0, animated: false });
        }}
        contentContainerStyle={styles.inner}
        style={styles.scroll}
      >
        {filter.tags.map((tag) => (
          <Pressable
            key={tag}
            onPress={() => onRemoveTag(tag)}
            accessibilityRole="button"
            accessibilityLabel={`Remove ${tag}`}
            testID={`token-${tag}`}
            style={[styles.token, { backgroundColor: c.accentBg }]}
          >
            <Text style={[styles.tokenText, { color: c.accentText }]}>{tag}</Text>
            {editing ? <Ionicons name="close" size={14} color={c.accentText} /> : null}
          </Pressable>
        ))}
        <TextInput
          ref={ref}
          value={filter.text}
          onChangeText={onChangeText}
          onKeyPress={(e) => {
            if (e.nativeEvent.key === "Backspace" && filter.text === "") onBackspaceEmpty();
          }}
          onFocus={() => {
            focused.current = true;
            setEditing(true);
            scroller.current?.scrollToEnd({ animated: true });
            onFocus?.();
          }}
          onBlur={() => {
            focused.current = false;
            setEditing(false);
            scroller.current?.scrollTo({ x: 0, animated: true });
            onBlur?.();
          }}
          placeholder={filter.tags.length ? "and…" : "Search or #tag"}
          placeholderTextColor={c.text3}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          accessibilityLabel="Search notes"
          testID="search-input"
          style={[styles.input, { color: c.text }]}
        />
      </ScrollView>
      {hasContent ? (
        <Pressable onPress={onClear} accessibilityRole="button" accessibilityLabel="Clear search" testID="search-clear" hitSlop={8} style={styles.clear}>
          <Ionicons name="close-circle" size={20} color={c.text3} />
        </Pressable>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  field: { flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1, flexDirection: "row", alignItems: "center", paddingLeft: 8 },
  scroll: { flex: 1 },
  inner: { alignItems: "center", gap: 6, paddingRight: 8, flexGrow: 1 },
  token: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 14, paddingHorizontal: 8, minHeight: 30 },
  tokenText: { fontFamily: fonts.mono, fontSize: 13 },
  input: { flexGrow: 1, width: 0, minWidth: 90, fontSize: 16, paddingVertical: 10, paddingLeft: 6 },
  clear: { paddingHorizontal: 8, minHeight: 44, justifyContent: "center" },
});
