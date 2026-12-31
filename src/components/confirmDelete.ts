import { Alert } from "react-native";

/** Asks before a delete (spec §3.2). `onCancel` also runs when the question is dismissed. */
export function confirmDelete(title: string, onDelete: () => void, onCancel: () => void = () => {}): void {
  Alert.alert(
    "Delete this note?",
    title,
    [
      { text: "Cancel", style: "cancel", onPress: onCancel },
      { text: "Delete", style: "destructive", onPress: onDelete },
    ],
    { cancelable: true, onDismiss: onCancel },
  );
}
