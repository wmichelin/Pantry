import React from "react";
import ReorderableList, {
  ReorderableListReorderEvent,
  useReorderableDrag,
  useIsActive,
  reorderItems,
} from "react-native-reorderable-list";

type DraggableWrapperProps = {
  children: (drag: () => void, isActive: boolean) => React.ReactNode;
};

function DraggableWrapper({ children }: DraggableWrapperProps) {
  const drag = useReorderableDrag();
  const isActive = useIsActive();
  return <>{children(drag, isActive)}</>;
}

type Props<T> = {
  items: T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, drag: () => void, isActive: boolean) => React.ReactNode;
  onReorder: (items: T[]) => void;
  /** When false, row cannot start a drag. Default: all rows draggable. */
  isDraggable?: (item: T) => boolean;
  ListHeaderComponent?: React.ReactElement | null;
  ListFooterComponent?: React.ReactElement | null;
  /** When false, FlatList does not scroll — parent owns scrolling. Default true. */
  scrollEnabled?: boolean;
};

export function SortableList<T>({
  items,
  keyExtractor,
  renderItem,
  onReorder,
  isDraggable,
  ListHeaderComponent,
  ListFooterComponent,
  scrollEnabled = true,
}: Props<T>) {
  const handleReorder = ({ from, to }: ReorderableListReorderEvent) => {
    // If a non-draggable row somehow moved, still report — caller normalizes.
    if (isDraggable && !isDraggable(items[from])) return;
    onReorder(reorderItems(items, from, to));
  };

  return (
    <ReorderableList
      data={items}
      keyExtractor={keyExtractor}
      renderItem={({ item }) => {
        const draggable = isDraggable ? isDraggable(item) : true;
        if (!draggable) {
          return <>{renderItem(item, () => {}, false)}</>;
        }
        return (
          <DraggableWrapper>
            {(drag, isActive) => renderItem(item, drag, isActive)}
          </DraggableWrapper>
        );
      }}
      onReorder={handleReorder}
      ListHeaderComponent={ListHeaderComponent ?? undefined}
      ListFooterComponent={ListFooterComponent ?? undefined}
      scrollEnabled={scrollEnabled}
      {...(!scrollEnabled ? { style: { flexGrow: 0 } } : {})}
    />
  );
}
