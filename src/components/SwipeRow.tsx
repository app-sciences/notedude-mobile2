import { Ionicons } from "@expo/vector-icons";
import { memo, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import ReanimatedSwipeable, { SwipeDirection, type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

import { confirmDelete } from "@/components/confirmDelete";
import { NoteRow } from "@/components/NoteRow";
import { noteTitle } from "@/domain/notes";
import { isArchived } from "@/domain/tags";
import type { TaskList } from "@/domain/taskLists";
import { TASK_CYCLE } from "@/domain/taskMode";
import { DONE_LIST, taskListOf } from "@/domain/taskMove";
import type { Note } from "@/domain/types";
import type { NoteActions } from "@/store/noteActions";
import { useTheme } from "@/ui/theme";

type IconName = ComponentProps<typeof Ionicons>["name"];

/** Three buttons of 76 points: on a 375-point phone the row's own title still shows beside them. */
const DRAWER = 228;
/** How far a one-action swipe goes before letting go does it. */
const COMMIT = 110;
const REFUSED = 96;
/** Settles in about a fifth of a second, without a bounce. */
const SPRING = { mass: 1, damping: 40, stiffness: 400 };
const LIST_ICONS: Record<string, IconName> = { today: "today-outline", todo: "list-outline", backlog: "file-tray-outline" };

interface Props {
  readonly note: Note;
  readonly now: number;
  readonly canDelete: boolean;
  readonly actions: NoteActions;
  readonly onPress: (id: string) => void;
  /** A row opened its buttons: the list closes the one that was open. */
  readonly onOpen: (row: SwipeableMethods) => void;
}

/**
 * A row of the list with its swipes (spec §4.6). Right archives on letting go; left asks, then deletes. A
 * task's right swipe stays open on Done, Move and Archive; Move turns the same three places into lists.
 */
export const SwipeRow = memo(function SwipeRow({ note, now, canDelete, actions, onPress, onOpen }: Props) {
  const c = useTheme();
  const row = useRef<SwipeableMethods>(null);
  const [moving, setMoving] = useState(false);
  const archived = isArchived(note);
  const list = taskListOf(note.content);
  const task = list !== undefined && !archived;
  const archiveLabel = archived ? "Unarchive" : "Archive";
  const openTargets = TASK_CYCLE.filter((l) => l !== list);

  const move = (to: TaskList) => {
    row.current?.close();
    actions.move(note, to);
  };
  const archive = () => actions.toggleArchived(note);
  const askDelete = () =>
    confirmDelete(noteTitle(note.content, !!note.recording), () => actions.remove(note), () => row.current?.close());

  const left = () =>
    !task ? (
      <View style={[styles.commit, { backgroundColor: c.accentBg }]} testID={`swipe-archive-${note.id}`}>
        <Label icon="archive-outline" text={archiveLabel} color={c.accentText} />
      </View>
    ) : moving ? (
      <View style={styles.drawer} testID={`swipe-lists-${note.id}`}>
        {TASK_CYCLE.map((l) => (
          <DrawerButton
            key={l.name}
            icon={LIST_ICONS[l.name]}
            text={l.name}
            label={l === list ? `${l.name}, already here` : `Move to ${l.name}`}
            color={l === list ? c.text3 : c.accentText}
            background={l === list ? c.surface : c.accentBg}
            disabled={l === list}
            onPress={() => move(l)}
          />
        ))}
      </View>
    ) : (
      <View style={styles.drawer} testID={`swipe-task-${note.id}`}>
        {list !== DONE_LIST ? (
          <DrawerButton icon="checkmark" text="Done" color={c.onAccent} background={c.ok} onPress={() => move(DONE_LIST)} />
        ) : null}
        <DrawerButton icon="arrow-forward" text="Move" label="Move to another list" color={c.accentText} background={c.accentBg} onPress={() => setMoving(true)} />
        <DrawerButton icon="archive-outline" text="Archive" color={c.text2} background={c.surface2} onPress={archive} />
      </View>
    );

  const right = () =>
    canDelete ? (
      <View style={[styles.commit, styles.end, { backgroundColor: c.rec }]} testID={`swipe-delete-${note.id}`}>
        <Label icon="trash-outline" text="Delete" color={c.onAccent} />
      </View>
    ) : (
      <View style={[styles.refused, { backgroundColor: c.surface2 }]} testID={`swipe-no-delete-${note.id}`}>
        <Label icon="lock-closed-outline" text="Can’t delete" color={c.text2} />
      </View>
    );

  return (
    <ReanimatedSwipeable
      ref={row}
      renderLeftActions={(progress) => <Side progress={progress} fill={!task}>{left()}</Side>}
      renderRightActions={(progress) => <Side progress={progress} fill={canDelete}>{right()}</Side>}
      leftThreshold={task ? DRAWER / 3 : COMMIT}
      rightThreshold={canDelete ? COMMIT : REFUSED / 2}
      overshootLeft={false}
      overshootRight={false}
      dragOffsetFromLeft={16}
      dragOffsetFromRight={-16}
      animationOptions={SPRING}
      onSwipeableWillOpen={(direction) => {
        if (direction === SwipeDirection.RIGHT && task && row.current) onOpen(row.current);
      }}
      onSwipeableOpen={(direction) => {
        if (direction === SwipeDirection.LEFT) {
          if (canDelete) askDelete();
          else {
            row.current?.close();
            actions.remove(note);
          }
        } else if (!task) archive();
      }}
      onSwipeableClose={() => setMoving(false)}
      testID={`swipe-${note.id}`}
    >
      <NoteRow
        note={note}
        now={now}
        onPress={onPress}
        // A screen reader can't swipe: the same actions are in the row's actions menu.
        actions={[
          ...(task && list !== DONE_LIST ? [{ name: "done", label: "Mark as done", run: () => actions.move(note, DONE_LIST) }] : []),
          ...(task ? openTargets.map((l) => ({ name: `move-${l.name}`, label: `Move to ${l.name}`, run: () => actions.move(note, l) })) : []),
          { name: "archive", label: archiveLabel, run: archive },
          ...(canDelete ? [{ name: "delete", label: "Delete", run: askDelete }] : []),
        ]}
      />
    </ReanimatedSwipeable>
  );
});

/**
 * One side's panel, drawn only while the row is pulled that way: both sides sit in the same place
 * behind the row, so the other one would cover it.
 */
function Side({ progress, fill, children }: { progress: SharedValue<number>; fill: boolean; children: ReactNode }) {
  const shown = useAnimatedStyle(() => ({ opacity: progress.value > 0 ? 1 : 0 }));
  return <Animated.View style={[styles.side, fill && styles.fill, shown]}>{children}</Animated.View>;
}

function Label({ icon, text, color }: { icon: IconName; text: string; color: string }) {
  return (
    <>
      <Ionicons name={icon} size={22} color={color} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.label, { color }]}>{text}</Text>
    </>
  );
}

interface DrawerButtonProps {
  readonly icon: IconName;
  readonly text: string;
  readonly label?: string;
  readonly color: string;
  readonly background: string;
  readonly disabled?: boolean;
  readonly onPress: () => void;
}

function DrawerButton({ icon, text, label = text, color, background, disabled = false, onPress }: DrawerButtonProps) {
  const c = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.button, { backgroundColor: background, borderLeftColor: c.bg }, pressed && styles.pressed]}
    >
      <Label icon={icon} text={text} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  side: { flexDirection: "row" },
  fill: { flex: 1 },
  commit: { flex: 1, justifyContent: "center", alignItems: "flex-start", paddingHorizontal: 24, gap: 4 },
  end: { alignItems: "flex-end" },
  refused: { width: REFUSED, justifyContent: "center", alignItems: "center", gap: 4 },
  drawer: { width: DRAWER, flexDirection: "row" },
  button: { flex: 1, borderLeftWidth: 1, justifyContent: "center", alignItems: "center", gap: 4 },
  pressed: { opacity: 0.7 },
  label: { fontSize: 13, fontWeight: "600" },
});
