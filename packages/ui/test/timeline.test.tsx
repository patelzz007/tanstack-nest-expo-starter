import {
  Timeline,
  TimelineContent,
  TimelineDate,
  TimelineHeader,
  TimelineIndicator,
  TimelineItem,
  TimelineSeparator,
  TimelineTitle,
} from '@repo/ui/components/timeline';
import { render, screen } from '@testing-library/react';

type Props = React.ComponentProps<typeof Timeline>;

const History = (props: Props) => (
  <Timeline {...props}>
    {['Kickoff', 'Design', 'Launch'].map((title, index) => (
      <TimelineItem key={title} step={index + 1} data-testid={title}>
        <TimelineHeader>
          <TimelineSeparator />
          <TimelineDate dateTime={`2026-0${index + 1}-01`}>Month {index + 1}</TimelineDate>
          <TimelineTitle>{title}</TimelineTitle>
          <TimelineIndicator />
        </TimelineHeader>
        <TimelineContent>{title} notes</TimelineContent>
      </TimelineItem>
    ))}
  </Timeline>
);

const completed = () =>
  ['Kickoff', 'Design', 'Launch'].filter((id) =>
    screen.getByTestId(id).hasAttribute('data-completed'),
  );

describe('Timeline', () => {
  it('completes only the first step by default', () => {
    render(<History />);

    expect(completed()).toEqual(['Kickoff']);
  });

  it('completes every step up to a controlled value and follows updates', () => {
    const { rerender } = render(<History value={2} />);
    expect(completed()).toEqual(['Kickoff', 'Design']);

    rerender(<History value={3} />);
    expect(completed()).toEqual(['Kickoff', 'Design', 'Launch']);
  });

  it('uses semantic elements and hides the decoration from assistive tech', () => {
    const { container } = render(<History orientation="horizontal" />);

    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3);
    expect(screen.getByText('Month 2')).toHaveAttribute('datetime', '2026-02-01');
    expect(container.querySelector('[data-slot="timeline"]')).toHaveAttribute(
      'data-orientation',
      'horizontal',
    );
    expect(container.querySelector('[data-slot="timeline-indicator"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
    expect(container.querySelector('[data-slot="timeline-separator"]')).toHaveAttribute(
      'aria-hidden',
      'true',
    );
  });

  it('requires items to sit inside a Timeline', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    expect(() => render(<TimelineItem step={1} />)).toThrow(
      'useTimeline must be used within a Timeline',
    );
    vi.restoreAllMocks();
  });
});
