import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@repo/ui/components/carousel';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

// jsdom has no layout, so Embla can never scroll; fake its API with a slide index.
const embla = vi.hoisted(() => {
  const listeners = new Set<(api: object) => void>();
  const state = { index: 0, axis: '' };
  const api = {
    canScrollPrev: () => state.index > 0,
    canScrollNext: () => state.index < 2,
    scrollPrev: () => {
      state.index -= 1;
      listeners.forEach((listener) => listener(api));
    },
    scrollNext: () => {
      state.index += 1;
      listeners.forEach((listener) => listener(api));
    },
    on: (event: string, listener: (api: object) => void) => {
      if (event === 'select') listeners.add(listener);
    },
    off: (_event: string, listener: (api: object) => void) => listeners.delete(listener),
  };
  return { api, state, listeners };
});

vi.mock('embla-carousel-react', () => ({
  default: (options: { axis: string }) => {
    embla.state.axis = options.axis;
    return [() => {}, embla.api];
  },
}));

const Slides = ({ orientation }: { orientation?: 'horizontal' | 'vertical' }) => (
  <Carousel aria-label="Photos" orientation={orientation}>
    <CarouselContent>
      <CarouselItem>One</CarouselItem>
      <CarouselItem>Two</CarouselItem>
      <CarouselItem>Three</CarouselItem>
    </CarouselContent>
    <CarouselPrevious />
    <CarouselNext />
  </Carousel>
);

const previous = () => screen.getByRole('button', { name: 'Previous slide' });
const next = () => screen.getByRole('button', { name: 'Next slide' });

describe('Carousel', () => {
  beforeEach(() => {
    embla.state.index = 0;
    embla.listeners.clear();
  });

  it('exposes a carousel region with slides', () => {
    render(<Slides />);

    expect(screen.getByRole('region', { name: 'Photos' })).toHaveAttribute(
      'aria-roledescription',
      'carousel',
    );
    expect(screen.getAllByRole('group')).toHaveLength(3);
  });

  it('enables the buttons only where there is somewhere to go', async () => {
    render(<Slides />);
    expect(previous()).toBeDisabled();

    await userEvent.click(next());
    expect(previous()).toBeEnabled();
    await userEvent.click(next());

    expect(next()).toBeDisabled();
    expect(embla.state.index).toBe(2);
  });

  it('scrolls with the arrow keys', async () => {
    render(<Slides />);
    await userEvent.click(next());

    await userEvent.keyboard('{ArrowLeft}');
    expect(embla.state.index).toBe(0);
    await userEvent.keyboard('{ArrowRight}');
    expect(embla.state.index).toBe(1);
  });

  it('switches Embla to the y axis when vertical', () => {
    render(<Slides orientation="vertical" />);

    expect(embla.state.axis).toBe('y');
  });
});
