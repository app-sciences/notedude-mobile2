import { router } from "expo-router";
import { useMemo } from "react";

import { TagSheetView } from "@/components/TagSheetView";
import { visibleNotes } from "@/domain/query";
import { ARCHIVED_TAG, extractTags, isArchived } from "@/domain/tags";
import { useFilter } from "@/store/filter";
import { useNotes } from "@/store/notes";

/** The tag sheet: every tag, most recent first; #archived last when there are archived notes. */
export default function TagsSheet() {
  const { notes } = useNotes();
  const { filter, setFilter } = useFilter();

  const usage = useMemo(() => {
    const active = extractTags(notes.filter((n) => !isArchived(n)));
    const archivedCount = notes.filter(isArchived).length;
    return archivedCount
      ? [...active, { tag: ARCHIVED_TAG, lastUsed: 0, count: archivedCount }]
      : active;
  }, [notes]);

  return (
    <TagSheetView
      usage={usage}
      initialPicked={filter.tags}
      countFor={(picked) => visibleNotes(notes, { tags: picked, text: filter.text }).length}
      onApply={(picked) => {
        setFilter((f) => ({ ...f, tags: picked }));
        router.back();
      }}
    />
  );
}
