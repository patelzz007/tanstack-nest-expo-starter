import {
  ChartContainer,
  ChartLegendContent,
  ChartStyle,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@repo/ui/components/chart';
import { render, screen } from '@testing-library/react';
import { Line, LineChart } from 'recharts';

const config: ChartConfig = {
  desktop: { label: 'Desktop visits', color: '#123456' },
  mobile: { label: 'Mobile visits', theme: { light: '#aaaaaa', dark: '#bbbbbb' } },
};

beforeEach(() => {
  // Recharts renders nothing into a zero-sized container, which is all jsdom reports.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 200));
});

afterEach(() => vi.restoreAllMocks());

describe('Chart', () => {
  it('publishes per-theme CSS colour variables for each series', () => {
    const { container } = render(<ChartStyle id="chart-x" config={config} />);
    const css = container.querySelector('style')?.textContent ?? '';
    const [light, dark] = css.split('.dark');

    expect(light).toContain('--color-desktop: #123456');
    expect(light).toContain('--color-mobile: #aaaaaa');
    expect(dark).toContain('--color-mobile: #bbbbbb');
  });

  it('labels tooltip rows from the config and formats numbers', () => {
    render(
      <ChartContainer config={config}>
        <ChartTooltipContent
          active
          label="desktop"
          payload={[{ name: 'desktop', dataKey: 'desktop', value: 12500, graphicalItemId: 'a' }]}
        />
      </ChartContainer>,
    );

    expect(screen.getAllByText('Desktop visits')).toHaveLength(2);
    expect(screen.getByText((12500).toLocaleString())).toBeInTheDocument();
  });

  it('shows no tooltip while inactive', () => {
    render(
      <ChartContainer config={config}>
        <ChartTooltipContent
          active={false}
          payload={[{ name: 'desktop', value: 1, graphicalItemId: 'a' }]}
        />
      </ChartContainer>,
    );

    expect(screen.queryByText('Desktop visits')).not.toBeInTheDocument();
  });

  it('names each series in the legend', () => {
    render(
      <ChartContainer config={config}>
        <ChartLegendContent
          payload={[
            { value: 'desktop', dataKey: 'desktop' },
            { value: 'mobile', dataKey: 'mobile' },
          ]}
        />
      </ChartContainer>,
    );

    expect(screen.getByText('Desktop visits')).toBeInTheDocument();
    expect(screen.getByText('Mobile visits')).toBeInTheDocument();
  });

  it('refuses to render tooltip content outside a container', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<ChartLegendContent />)).toThrow(/ChartContainer/);
  });
});

type TooltipProps = Partial<React.ComponentProps<typeof ChartTooltipContent>>;

const series: ChartConfig = {
  desktop: { label: 'Desktop visits', color: '#123456' },
  mobile: { label: 'Mobile visits' },
  safari: { label: 'Safari', icon: () => <svg data-testid="safari-icon" /> },
};

const tooltip = (props: TooltipProps, chart: ChartConfig = series) =>
  render(
    <ChartContainer id="fixed" config={chart}>
      <ChartTooltipContent active {...props} />
    </ChartContainer>,
  );

const row = (extra: Partial<NonNullable<TooltipProps['payload']>[number]> = {}) => ({
  name: 'desktop',
  dataKey: 'desktop',
  value: 7,
  graphicalItemId: 'a',
  ...extra,
});

const indicator = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[class*="border-(--color-border)"]');

describe('Chart rendering', () => {
  it('names the container after its id and publishes no styles without colours', () => {
    const { container } = tooltip({ payload: [] }, { desktop: { label: 'Desktop' } });

    expect(container.querySelector('[data-chart]')).toHaveAttribute('data-chart', 'chart-fixed');
    expect(container.querySelector('style')).toBeNull();
  });

  it('omits a variable for a theme whose colour is empty', () => {
    const { container } = render(
      <ChartStyle id="x" config={{ a: { theme: { light: '#fff', dark: '' } } }} />,
    );

    const [light, dark] = (container.querySelector('style')?.textContent ?? '').split('.dark');
    expect(light).toContain('--color-a: #fff');
    expect(dark).not.toContain('--color-a');
  });

  it('draws a chart with the tooltip component it re-exports', () => {
    const { container } = render(
      <ChartContainer config={series}>
        <LineChart data={[{ desktop: 1 }]}>
          <Line dataKey="desktop" isAnimationActive={false} />
          <ChartTooltip content={<ChartTooltipContent />} />
        </LineChart>
      </ChartContainer>,
    );

    expect(container.querySelector('.recharts-surface')).toBeInTheDocument();
  });

  it('renders nothing while active without any rows', () => {
    const { container } = tooltip({});

    expect(container.querySelector('.shadow-xl')).toBeNull();
  });

  it('can hide the heading', () => {
    tooltip({ hideLabel: true, label: 'desktop', payload: [row()] });

    expect(screen.getAllByText('Desktop visits')).toHaveLength(1);
  });

  it('heads the tooltip with an unconfigured text label as it is', () => {
    tooltip({ label: 'January', payload: [row()] });

    expect(screen.getByText('January')).toBeInTheDocument();
  });

  it('takes the heading from the series when the label is not text', () => {
    tooltip({ label: 3, payload: [row()] });

    expect(screen.getAllByText('Desktop visits')).toHaveLength(2);
  });

  it('takes the heading from the field named by labelKey', () => {
    tooltip({ labelKey: 'mobile', label: 'January', payload: [row()] });

    expect(screen.getByText('Mobile visits')).toBeInTheDocument();
    expect(screen.queryByText('January')).not.toBeInTheDocument();
  });

  it('passes the heading and rows to labelFormatter', () => {
    const labelFormatter = vi.fn(() => 'formatted heading');
    const payload = [row()];
    tooltip({ labelFormatter, payload });

    expect(screen.getByText('formatted heading')).toBeInTheDocument();
    expect(labelFormatter).toHaveBeenCalledWith('Desktop visits', payload);
  });

  it('shows no heading when nothing names the series', () => {
    tooltip({ payload: [row({ name: 'tablet', dataKey: 'tablet' })] }, {});

    expect(screen.getAllByText('tablet')).toHaveLength(1);
  });

  it('falls back from the data key to the name, then to "value"', () => {
    const chart: ChartConfig = { value: { label: 'Fallback' }, named: { label: 'By name' } };
    const { unmount } = tooltip({ payload: [{ name: 'named', graphicalItemId: 'a' }] }, chart);
    expect(screen.getAllByText('By name')).toHaveLength(2);
    unmount();

    tooltip({ payload: [{ graphicalItemId: 'a' }] }, chart);
    expect(screen.getAllByText('Fallback')).toHaveLength(2);
  });

  it('names a row by its data key when it has no name', () => {
    tooltip({ hideLabel: true, payload: [row({ name: undefined })] });

    expect(screen.getByText('Desktop visits')).toBeInTheDocument();
  });

  it('reads the config key from the row, then from its data', () => {
    tooltip({
      hideLabel: true,
      nameKey: 'browser',
      payload: [
        row({ payload: { browser: 'mobile' } }),
        Object.assign(row({ graphicalItemId: 'b' }), { browser: 'safari' }),
      ],
    });

    expect(screen.getByText('Mobile visits')).toBeInTheDocument();
    expect(screen.getByText('Safari')).toBeInTheDocument();
    expect(screen.getByTestId('safari-icon')).toBeInTheDocument();
  });

  it('skips rows of type none', () => {
    tooltip({ hideLabel: true, payload: [row({ type: 'none' })] });

    expect(screen.queryByText('Desktop visits')).not.toBeInTheDocument();
  });

  it('formats each row with formatter', () => {
    const formatter = vi.fn(() => 'custom row');
    tooltip({ formatter, payload: [row()] });

    expect(screen.getByText('custom row')).toBeInTheDocument();
    expect(formatter).toHaveBeenCalledWith(7, 'desktop', expect.anything(), 0, undefined);
  });

  it('shows text values as they are, infinities as numbers and omits a missing value', () => {
    const { unmount, container } = tooltip({ payload: [row({ value: '12500' })] });
    expect(screen.getByText('12500')).toBeInTheDocument();
    unmount();

    const second = tooltip({ payload: [row({ value: Infinity })] });
    expect(screen.getByText(Infinity.toLocaleString())).toBeInTheDocument();
    second.unmount();

    tooltip({ payload: [row({ value: undefined })] });
    expect(container.querySelector('.tabular-nums')).toBeNull();
  });

  it('colours the indicator from the colour prop, the data fill or the series', () => {
    const colours = (props: TooltipProps) => {
      const view = tooltip(props);
      const style = indicator(view.container)?.style;
      const result = [
        style?.getPropertyValue('--color-bg'),
        style?.getPropertyValue('--color-border'),
      ];
      view.unmount();
      return result;
    };
    const payload = [row({ color: '#333333', payload: { fill: '#222222' } })];

    expect(colours({ color: '#111111', payload })).toEqual(['#111111', '#111111']);
    expect(colours({ payload })).toEqual(['#222222', '#222222']);
    expect(colours({ payload: [row({ color: '#333333' })] })).toEqual(['#333333', '#333333']);
  });

  it('nests the heading inside a single row with a line or dashed indicator', () => {
    const line = tooltip({ indicator: 'line', label: 'desktop', payload: [row()] });
    expect(indicator(line.container)).toHaveClass('w-1');
    expect(line.container.querySelector('.items-end')).toHaveTextContent('Desktop visits');
    line.unmount();

    const dashed = tooltip({ indicator: 'dashed', payload: [row()] });
    expect(indicator(dashed.container)).toHaveClass('border-dashed', 'my-0.5');
  });

  it('can hide the indicator', () => {
    const { container } = tooltip({ hideIndicator: true, payload: [row()] });

    expect(indicator(container)).toBeNull();
  });

  it('renders no legend without series', () => {
    const { container } = render(
      <ChartContainer config={series}>
        <ChartLegendContent payload={[]} />
      </ChartContainer>,
    );

    expect(container.querySelector('.justify-center.gap-4')).toBeNull();
  });

  it('renders legend icons unless hidden, above or below the chart', () => {
    const legend = (props: React.ComponentProps<typeof ChartLegendContent>) =>
      render(
        <ChartContainer config={series}>
          <ChartLegendContent {...props} />
        </ChartContainer>,
      );
    const hidden: NonNullable<React.ComponentProps<typeof ChartLegendContent>['payload']>[number] =
      { value: 'ghost', dataKey: 'desktop', type: 'none' };
    const payload = [{ value: 'safari', dataKey: 'safari', color: '#ff0000' }, hidden];

    const top = legend({ verticalAlign: 'top', payload });
    expect(screen.getByTestId('safari-icon')).toBeInTheDocument();
    expect(screen.queryByText('Desktop visits')).not.toBeInTheDocument();
    expect(screen.getByText('Safari').parentElement).toHaveClass('pb-3');
    top.unmount();

    const swatch = legend({ hideIcon: true, payload });
    expect(screen.queryByTestId('safari-icon')).not.toBeInTheDocument();
    expect(swatch.container.querySelector('.h-2.w-2')).toHaveStyle({ backgroundColor: '#ff0000' });
    swatch.unmount();

    const byValue = legend({ payload: [{ value: 'x' }] });
    expect(byValue.container.querySelector('.pt-3')).toBeInTheDocument();
  });
});
