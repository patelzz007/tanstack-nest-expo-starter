/*
 * A pie label's box is typed as polar or cartesian, and a pie only ever hands over a polar
 * one. The label is wrapped here so a test can hand each example a cartesian box.
 */
import { Pattern as Chart19 } from '@repo/ui/components/examples/c-chart-19';
import { Pattern as Chart20 } from '@repo/ui/components/examples/c-chart-20';
import { Pattern as Chart22 } from '@repo/ui/components/examples/c-chart-22';
import { act, render } from '@testing-library/react';
import { createElement, type ComponentProps, type JSX } from 'react';
import type * as Recharts from 'recharts';

vi.mock('recharts', async (importOriginal) => {
  const actual = await importOriginal<typeof Recharts>();
  return {
    ...actual,
    Label: ({ content, ...props }: ComponentProps<typeof actual.Label>): JSX.Element =>
      createElement(actual.Label, {
        ...props,
        content:
          content instanceof Function
            ? () => content({ viewBox: { x: 0, y: 0, width: 10, height: 10 } })
            : content,
      }),
  };
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 200));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pie centre labels', () => {
  it.each([
    { name: 'chart 19', Chart: Chart19, centre: 'Total Visits' },
    { name: 'chart 20', Chart: Chart20, centre: 'Completed' },
    { name: 'chart 22', Chart: Chart22, centre: 'Paid Users' },
  ])('$name writes nothing without a centre point', async ({ Chart, centre }) => {
    const { container } = render(<Chart />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    expect(container.querySelector('.recharts-pie')).not.toBeNull();
    const written = [...container.querySelectorAll('svg text')]
      .map((node) => node.textContent)
      .join('');
    expect(written).not.toContain(centre);
  });
});
