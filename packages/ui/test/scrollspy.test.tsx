import { Scrollspy } from '@repo/ui/components/scrollspy';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';

const SECTIONS = ['intro', 'usage', 'api'];

const Page = (props: { onUpdate?: (id: string) => void; history?: boolean; offset?: number }) => {
  const targetRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <Scrollspy targetRef={targetRef} {...props}>
        {SECTIONS.map((id) => (
          <a key={id} href={`#${id}`} data-scrollspy-anchor={id}>
            {id} link
          </a>
        ))}
      </Scrollspy>
      <div ref={targetRef} data-testid="scroller">
        {SECTIONS.map((id) => (
          <section key={id} id={id}>
            {id}
          </section>
        ))}
      </div>
    </>
  );
};

const layout = () => {
  SECTIONS.forEach((id, index) => {
    const section = document.getElementById(id);
    if (section)
      Object.defineProperty(section, 'offsetTop', { configurable: true, value: index * 300 });
  });
  const scroller = screen.getByTestId('scroller');
  Object.defineProperty(scroller, 'scrollHeight', { configurable: true, value: 900 });
  Object.defineProperty(scroller, 'clientHeight', { configurable: true, value: 200 });
  return scroller;
};

const activeLinks = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('data-active') === 'true')
    .map((link) => link.textContent);

const scrollBy = (scroller: HTMLElement, top: number) => {
  scroller.scrollTop = top;
  fireEvent.scroll(scroller);
};

describe('Scrollspy', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/');
  });
  afterEach(() => vi.useRealTimers());

  it('marks the section that has reached the top and syncs the hash', () => {
    const onUpdate = vi.fn();
    render(<Page onUpdate={onUpdate} />);
    const scroller = layout();

    scrollBy(scroller, 320);

    expect(activeLinks()).toEqual(['usage link']);
    expect(onUpdate).toHaveBeenLastCalledWith('usage');
    expect(window.location.hash).toBe('#usage');
  });

  it('activates the last anchor at the bottom of the scroller', () => {
    render(<Page />);
    const scroller = layout();

    scrollBy(scroller, 700);

    expect(activeLinks()).toEqual(['api link']);
  });

  it('applies the offset when deciding which section is current', () => {
    render(<Page offset={50} />);
    const scroller = layout();

    scrollBy(scroller, 260);

    expect(activeLinks()).toEqual(['usage link']);
  });

  it('scrolls to the section when an anchor is clicked, without navigating', () => {
    render(<Page offset={20} />);
    const scroller = layout();
    const scrollTo = vi.spyOn(scroller, 'scrollTo');

    const notCancelled = fireEvent.click(screen.getByRole('link', { name: 'api link' }));

    expect(notCancelled).toBe(false);
    expect(scrollTo).toHaveBeenCalledWith({ top: 580, left: 0, behavior: 'smooth' });
    expect(activeLinks()).toEqual(['api link']);
  });

  it('leaves the URL alone when history is off', () => {
    render(<Page history={false} />);
    const scroller = layout();

    scrollBy(scroller, 320);

    expect(activeLinks()).toEqual(['usage link']);
    expect(window.location.hash).toBe('');
  });

  it('goes to the section named by the URL hash after mounting', () => {
    window.history.replaceState({}, '', '/#usage');
    const onUpdate = vi.fn();
    render(<Page onUpdate={onUpdate} />);
    layout();

    act(() => vi.advanceTimersByTime(100));

    expect(onUpdate).toHaveBeenCalledWith('usage');
  });
});
