import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { example } from './examples-e1.fixtures';

// jsdom has no layout, so Embla can never scroll. Each carousel gets a fake API with as many
// snaps as it has slides.
const embla = vi.hoisted(() => {
  type Listener = (api: object) => void;
  const create = () => {
    const listeners = { select: new Set<Listener>(), reInit: new Set<Listener>() };
    const state = { index: 0, root: document.createElement('div') };
    const count = (): number => state.root.querySelectorAll('[data-slot="carousel-item"]').length;
    const go = (index: number): void => {
      state.index = index;
      listeners.select.forEach((listener) => listener(api));
    };
    const api = {
      canScrollPrev: () => state.index > 0,
      canScrollNext: () => state.index < count() - 1,
      scrollPrev: () => go(state.index - 1),
      scrollNext: () => go(state.index + 1),
      scrollTo: (index: number) => go(index),
      selectedScrollSnap: () => state.index,
      scrollSnapList: () => Array.from({ length: count() }, (_, index) => index),
      on: (event: 'select' | 'reInit', listener: Listener) => listeners[event].add(listener),
      off: (event: 'select' | 'reInit', listener: Listener) => listeners[event].delete(listener),
      reInit: () => listeners.reInit.forEach((listener) => listener(api)),
    };
    const ref = (node: HTMLElement | null): void => {
      if (node instanceof HTMLDivElement) state.root = node;
    };
    return { api, ref, state, listeners };
  };
  return { create, instances: new Array<ReturnType<typeof create>>() };
});

vi.mock('embla-carousel-react', async () => {
  const { useState } = await import('react');
  return {
    default: () => {
      const [instance] = useState(() => {
        const created = embla.create();
        embla.instances.push(created);
        return created;
      });
      return [instance.ref, instance.api];
    },
  };
});

const setup = (name: string): ReturnType<typeof render> => {
  const Example = example(name);
  return render(<Example />);
};

const instance = (index: number): (typeof embla.instances)[number] => {
  const found = embla.instances.at(index);
  if (!found) throw new Error('no carousel');
  return found;
};

const listening = (): number =>
  embla.instances.reduce(
    (sum, { listeners }) => sum + listeners.select.size + listeners.reInit.size,
    0,
  );

beforeEach(() => {
  embla.instances.length = 0;
});

describe('carousel examples', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8])('c-carousel-%i steps forwards and back', (n) => {
    setup(`c-carousel-${n}`);
    const previous = screen.getByRole('button', { name: 'Previous slide' });
    const next = screen.getByRole('button', { name: 'Next slide' });
    expect(previous).toBeDisabled();
    fireEvent.click(next);
    expect(instance(0).state.index).toBe(1);
    expect(previous).toBeEnabled();
    fireEvent.click(previous);
    expect(instance(0).state.index).toBe(0);
  });

  it.each(['c-carousel-9', 'c-carousel-10'])(
    '%s keeps the thumbnails and the slide together',
    (name) => {
      const { unmount } = setup(name);
      const main = instance(0);
      const thumbs = instance(1);
      const thumb = (n: number): Element => {
        const frame = screen.getByAltText(`Thumb ${n}`).parentElement;
        if (!frame) throw new Error('no frame');
        return frame;
      };
      expect(thumb(1)).toHaveClass('opacity-100');

      fireEvent.click(thumb(4));
      expect(main.state.index).toBe(3);
      expect(thumbs.state.index).toBe(3);
      expect(thumb(4)).toHaveClass('opacity-100');
      expect(thumb(1)).not.toHaveClass('opacity-100');

      act(() => main.api.scrollTo(6));
      expect(thumbs.state.index).toBe(6);
      expect(thumb(7)).toHaveClass('opacity-100');

      act(() => main.api.reInit());
      expect(thumbs.state.index).toBe(6);

      unmount();
      expect(listening()).toBe(0);
    },
  );

  it('c-carousel-11 offers a dot per slide and follows the current one', () => {
    const { unmount } = setup('c-carousel-11');
    const dot = (n: number): HTMLElement =>
      screen.getByRole('button', { name: `Go to slide ${n}` });
    expect(screen.getAllByRole('button', { name: /Go to slide/ })).toHaveLength(5);
    expect(dot(1)).toHaveClass('opacity-100');

    fireEvent.click(dot(3));
    expect(instance(0).state.index).toBe(2);
    expect(dot(3)).toHaveClass('opacity-100');
    expect(dot(1)).not.toHaveClass('opacity-100');

    unmount();
    expect(listening()).toBe(0);
  });

  it.each([
    ['c-carousel-9', /Thumb 1"/],
    ['c-carousel-10', /Thumb 1"/],
    ['c-carousel-11', /alt="Slide 1"/],
  ])('%s renders on a server, before any carousel exists', (name, expected) => {
    const Example = example(name);
    const html = renderToString(<Example />);
    expect(html).toMatch(expected);
    expect(html).not.toContain('Go to slide');
  });
});
