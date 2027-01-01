import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BacklogReorderList } from '@/components/agile/backlog-reorder-list';
import type { BacklogTaskItem } from '@/types/agile';

type PanHandler = (event?: { translationY: number }, success?: boolean) => void;

const mockPans: Record<string, PanHandler>[] = [];

// Records the builder calls so a test can drive a drag the way the native side would.
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children?: unknown }) => children ?? null,
  Gesture: {
    Pan: () => {
      const calls: Record<string, PanHandler> = {};
      const gesture: object = new Proxy(
        {},
        {
          get: (_target, name: string) => (handler: PanHandler) => {
            calls[name] = handler;
            return gesture;
          },
        },
      );
      mockPans.push(calls);
      return gesture;
    },
  },
}));

const makeItem = (id: string): BacklogTaskItem => ({
  id,
  taskKey: id.toUpperCase(),
  columnId: 'col',
  columnName: 'To do',
  statusCategory: 'TODO',
  title: `Card ${id}`,
  priority: 'MEDIUM',
  issueType: 'TASK',
  storyPoints: 1,
  assigneeId: null,
  assigneeIds: [],
  dueDate: null,
  sprintId: null,
  backlogRank: id,
  labels: [],
  blockedByCount: 0,
  blocked: false,
  checklistCompleted: 0,
  checklistTotal: 0,
  attachmentCount: 0,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
});

const ITEMS = ['a', 'b', 'c', 'd'].map(makeItem);
const order = () =>
  screen.getAllByTestId(/^backlog-reorder-list-row-/).map((row) => String(row.props.testID).slice(-1));

async function setup(onReorder: jest.Mock) {
  mockPans.length = 0;
  const view = (items: BacklogTaskItem[]) => (
    <BacklogReorderList
      items={items}
      members={[]}
      onReorder={onReorder}
      onPressTask={jest.fn()}
      onMoveToSprint={jest.fn()}
    />
  );
  await render(view(ITEMS));
  const pans = mockPans.slice(0, ITEMS.length);
  for (const item of ITEMS) {
    await fireEvent(screen.getByTestId(`backlog-reorder-list-row-${item.id}`), 'layout', {
      nativeEvent: { layout: { height: 100 } },
    });
  }
  return {
    rerender: (items: BacklogTaskItem[]) => screen.rerender(view(items)),
    drag: (index: number, translationY: number) =>
      act(async () => {
        pans[index].onStart();
        pans[index].onUpdate({ translationY });
        pans[index].onFinalize({ translationY }, true);
      }),
  };
}

describe('BacklogReorderList drag', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows the dropped order at once and reports the new neighbours', async () => {
    const onReorder = jest.fn();
    const { drag } = await setup(onReorder);
    await drag(0, 220);

    expect(onReorder).toHaveBeenCalledWith(0, 2, {
      taskId: 'a',
      previousTaskId: 'c',
      nextTaskId: 'd',
    });
    expect(order()).toEqual(['b', 'c', 'a', 'd']);
  });

  it('puts the card back when the parent never accepts the move', async () => {
    const { drag } = await setup(jest.fn());
    await drag(3, -120);
    expect(order()).toEqual(['a', 'b', 'd', 'c']);

    await act(async () => jest.runOnlyPendingTimers());
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('follows the parent after a rollback to the original list', async () => {
    const { drag, rerender } = await setup(jest.fn());
    await drag(0, 120);
    await rerender([ITEMS[1], ITEMS[0], ITEMS[2], ITEMS[3]]);
    await rerender(ITEMS);
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('ignores a drag that ends where it started', async () => {
    const onReorder = jest.fn();
    const { drag } = await setup(onReorder);
    await drag(1, 20);
    expect(onReorder).not.toHaveBeenCalled();
    expect(order()).toEqual(['a', 'b', 'c', 'd']);
  });
});
