import { ChartBar as Chart1 } from '@repo/ui/components/examples/c-chart-1';
import { ChartBar as Chart2 } from '@repo/ui/components/examples/c-chart-2';
import { ChartBarPattern as Chart3 } from '@repo/ui/components/examples/c-chart-3';
import { ChartBarPattern as Chart4 } from '@repo/ui/components/examples/c-chart-4';
import { ChartBarPattern as Chart5 } from '@repo/ui/components/examples/c-chart-5';
import { Chart3D as Chart6 } from '@repo/ui/components/examples/c-chart-6';
import { Pattern as Chart7 } from '@repo/ui/components/examples/c-chart-7';
import { Chart3D as Chart8 } from '@repo/ui/components/examples/c-chart-8';
import { ChartBarPattern as Chart9 } from '@repo/ui/components/examples/c-chart-9';
import { ChartDuotone as Chart10 } from '@repo/ui/components/examples/c-chart-10';
import { Pattern as Chart11 } from '@repo/ui/components/examples/c-chart-11';
import { ChartVerticalBars as Chart12 } from '@repo/ui/components/examples/c-chart-12';
import { Pattern as Chart13 } from '@repo/ui/components/examples/c-chart-13';
import { Pattern as Chart14 } from '@repo/ui/components/examples/c-chart-14';
import { Pattern as Chart15 } from '@repo/ui/components/examples/c-chart-15';
import { Pattern as Chart16 } from '@repo/ui/components/examples/c-chart-16';
import { Pattern as Chart17 } from '@repo/ui/components/examples/c-chart-17';
import { Pattern as Chart18 } from '@repo/ui/components/examples/c-chart-18';
import { Pattern as Chart19 } from '@repo/ui/components/examples/c-chart-19';
import { Pattern as Chart20 } from '@repo/ui/components/examples/c-chart-20';
import { Pattern as Chart21 } from '@repo/ui/components/examples/c-chart-21';
import { Pattern as Chart22 } from '@repo/ui/components/examples/c-chart-22';
import { Pattern as Chart23 } from '@repo/ui/components/examples/c-chart-23';
import { Pattern as Chart24 } from '@repo/ui/components/examples/c-chart-24';
import { Pattern as Chart25 } from '@repo/ui/components/examples/c-chart-25';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ComponentType } from 'react';

const wait = (ms: number): Promise<void> =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom lays nothing out; give the chart a size so it draws and can be pointed at.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 200));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Renders a chart and lets its drawing animation finish. */
async function draw(Chart: ComponentType): Promise<HTMLElement> {
  const { container } = render(<Chart />);
  await wait(2000);
  return container;
}

/** Fires at the first element matching the selector, which must exist. */
async function point(
  container: HTMLElement,
  selector: string,
  fire: (element: Element) => void,
): Promise<void> {
  const element = container.querySelector(selector);
  expect(element).not.toBeNull();
  if (element) fire(element);
  await wait(200);
}

const hover = (container: HTMLElement): Promise<void> =>
  point(container, '.recharts-wrapper', (wrapper) => {
    fireEvent.mouseMove(wrapper, { clientX: 130, clientY: 100 });
  });

const arrowRight = (container: HTMLElement): Promise<void> =>
  point(container, 'svg.recharts-surface', (surface) => {
    fireEvent.focus(surface);
    fireEvent.keyDown(surface, { key: 'ArrowRight' });
  });

const tooltip = (container: HTMLElement): Element | null =>
  container.querySelector('.recharts-tooltip-wrapper');

describe('chart examples', () => {
  it.each([
    { name: 'chart 1', Chart: Chart1, tooltip: 'May 2024Desktop$460' },
    { name: 'chart 2', Chart: Chart2, tooltip: 'March 2024Desktop230Mobile120' },
    { name: 'chart 3', Chart: Chart3, tooltip: 'May 2024Desktop460' },
    { name: 'chart 4', Chart: Chart4, tooltip: 'May 2024Desktop460' },
    { name: 'chart 5', Chart: Chart5, tooltip: 'Mar 2024Desktop510Mobile280' },
    { name: 'chart 6', Chart: Chart6, tooltip: 'Jun 2024Desktop780' },
    { name: 'chart 7', Chart: Chart7, tooltip: 'May 2024Desktop209' },
    { name: 'chart 8', Chart: Chart8, tooltip: 'Jun 2024Desktop780' },
    { name: 'chart 9', Chart: Chart9, tooltip: 'Mar 2024Desktop510Mobile280' },
    { name: 'chart 10', Chart: Chart10, tooltip: 'May 2024Desktop400' },
    { name: 'chart 11', Chart: Chart11, tooltip: 'May 2024Desktop534' },
    { name: 'chart 12', Chart: Chart12, tooltip: 'Mar 2024Desktop512Mobile389' },
    { name: 'chart 13', Chart: Chart13, tooltip: 'March 2024Visitors2,600' },
    { name: 'chart 14', Chart: Chart14, tooltip: 'March 2024Referral420Paid540Organic1,380' },
    { name: 'chart 15', Chart: Chart15, tooltip: 'April 2024Connections85' },
    { name: 'chart 16', Chart: Chart16, tooltip: 'W4Signups92' },
    { name: 'chart 18', Chart: Chart18, tooltip: 'May 2024Webhooks1,920API Calls2,100' },
    { name: 'chart 23', Chart: Chart23, tooltip: 'SecurityProficiency62' },
    { name: 'chart 24', Chart: Chart24, tooltip: 'DXScore78' },
  ])('$name describes the hovered point', async ({ Chart, tooltip: text }) => {
    const container = await draw(Chart);
    expect(tooltip(container)).toHaveTextContent('');

    await hover(container);

    expect(tooltip(container)).toHaveTextContent(text);
  });

  it('describes the radial scores from the keyboard', async () => {
    const container = await draw(Chart25);

    await arrowRight(container);

    expect(tooltip(container)).toHaveTextContent('ScoreScore76/100');
  });

  it('shows the value of the conversion bar under the pointer until it leaves', async () => {
    const container = await draw(Chart11);
    expect(screen.getByText('$123')).toBeInTheDocument();

    await point(container, 'rect[rx="3"]', (bar) => {
      fireEvent.mouseEnter(bar);
    });
    expect(screen.queryByText('$123')).not.toBeInTheDocument();
    expect(container.querySelector('svg text.font-mono')).not.toBeNull();

    await point(container, '.recharts-wrapper', (wrapper) => {
      fireEvent.mouseLeave(wrapper);
    });
    expect(screen.getByText('$123')).toBeInTheDocument();
  });

  it('steps through the forecast chart from the keyboard', async () => {
    const container = await draw(Chart17);

    await arrowRight(container);

    expect(tooltip(container)).toHaveTextContent('February 2024Forecast$4,200');
  });

  it.each([
    { name: 'chart 19', Chart: Chart19, centre: '13.9kTotal Visits', tooltip: 'VisitsDirect4,200' },
    { name: 'chart 20', Chart: Chart20, centre: '50%Completed', tooltip: 'TasksCompleted186' },
    { name: 'chart 21', Chart: Chart21, centre: '', tooltip: 'BugsCritical14' },
    { name: 'chart 22', Chart: Chart22, centre: '10,200Paid Users', tooltip: 'UsersFree12,800' },
  ])('$name labels its centre and the hovered slice', async ({ Chart, centre, tooltip: text }) => {
    const container = await draw(Chart);
    expect(
      [...container.querySelectorAll('svg text')].map((node) => node.textContent).join(''),
    ).toContain(centre);

    await point(container, '.recharts-pie-sector, .recharts-sector', (sector) => {
      fireEvent.mouseEnter(sector);
    });

    expect(tooltip(container)).toHaveTextContent(text);
  });
});
