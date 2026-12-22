import { ScrollView, StyleSheet } from "react-native";

import { Chip } from "@/components/Chip";
import type { TaskList } from "@/domain/taskLists";

interface Props {
  /** The cycle's lists, each with how many notes it would show. */
  readonly lists: readonly { readonly list: TaskList; readonly count: number }[];
  readonly active: TaskList;
  readonly onPick: (list: TaskList) => void;
}

/** The chip row while a task list shows: today, todo, backlog, with counts (spec §4.5). */
export function TaskListChips({ lists, active, onPick }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.row}
      testID="task-chip-row"
    >
      {lists.map(({ list, count }) => {
        const on = list === active;
        return (
          <Chip
            key={list.name}
            label={list.name}
            count={count}
            selected={on}
            onPress={() => onPick(list)}
            accessibilityLabel={`${list.name}, ${count} ${count === 1 ? "task" : "tasks"}${on ? ", showing" : ""}`}
            testID={`task-chip-${list.name}`}
          />
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 12, gap: 8, alignItems: "center", minHeight: 36 },
});
