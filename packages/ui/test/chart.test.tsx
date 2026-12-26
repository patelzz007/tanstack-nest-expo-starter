import {
  ChartContainer,
  ChartLegendContent,
  ChartStyle,
  ChartTooltipContent,
  type ChartConfig,
} from '@repo/ui/components/chart';
import { render, screen } from '@testing-library/react';

const config: ChartConfig = {
  desktop: { label: 'Desktop visits', color: '#123456' },
  mobile: { label: 'Mobile visits', theme: { light: '#aaaaaa', dark: '#bbbbbb' } },
};

describe('Chart', () => {
  beforeEach(() => {
    // Recharts renders nothing into a zero-sized container, which is all jsdom reports.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 320, 200),
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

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
