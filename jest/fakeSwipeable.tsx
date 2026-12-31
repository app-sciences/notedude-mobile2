// Jest has no layout or UI thread, so a real drag can't open a row. This stand-in for
// react-native-gesture-handler's ReanimatedSwipeable shows both sides, and a "swipe" event on it
// ("left" or "right") means "let go past the threshold".
import { useImperativeHandle, type ReactNode, type Ref } from "react";
import { View } from "react-native";

export enum SwipeDirection {
  LEFT = "left",
  RIGHT = "right",
}

interface Props {
  readonly ref?: Ref<{ close(): void }>;
  readonly testID?: string;
  readonly children: ReactNode;
  readonly renderLeftActions: (progress: { value: number }) => ReactNode;
  readonly renderRightActions: (progress: { value: number }) => ReactNode;
  readonly onSwipeableWillOpen?: (direction: SwipeDirection) => void;
  readonly onSwipeableOpen?: (direction: SwipeDirection) => void;
  readonly onSwipeableClose?: (direction: SwipeDirection) => void;
}

const SHOWN = { value: 1 };

export default function FakeSwipeable({
  ref, testID, children, renderLeftActions, renderRightActions, onSwipeableWillOpen, onSwipeableOpen, onSwipeableClose,
}: Props) {
  useImperativeHandle(ref, () => ({ close: () => onSwipeableClose?.(SwipeDirection.LEFT) }));
  const swipe = {
    onSwipe: (direction: SwipeDirection) => {
      onSwipeableWillOpen?.(direction);
      onSwipeableOpen?.(direction);
    },
  };
  return (
    <View testID={testID} {...swipe}>
      {renderLeftActions(SHOWN)}
      {renderRightActions(SHOWN)}
      {children}
    </View>
  );
}
