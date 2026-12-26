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

type TargetRef = NonNullable<React.ComponentProps<typeof Scrollspy>['targetRef']>;

/** Renders anchors and sections with a caller-chosen scroll target, so no wrapper is implied. */
const Spy = ({
  targetRef,
  anchors = SECTIONS,
  ...props
}: Partial<React.ComponentProps<typeof Scrollspy>> & { anchors?: string[] }) => (
  <>
    <Scrollspy targetRef={targetRef} {...props}>
      {anchors.map((id) => (
        <a key={id} href={`#${id}`} data-scrollspy-anchor={id}>
          {id} link
        </a>
      ))}
    </Scrollspy>
    {SECTIONS.map((id) => (
      <section key={id} id={id}>
        {id}
      </section>
    ))}
  </>
);

const offsetSections = () => {
  SECTIONS.forEach((id, index) => {
    const section = document.getElementById(id);
    if (section)
      Object.defineProperty(section, 'offsetTop', { configurable: true, value: index * 300 });
  });
};

const sized = (element: HTMLElement) => {
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: 900 });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: 200 });
  return element;
};

const link = (id: string) => screen.getByRole('link', { name: `${id} link` });

describe('Scrollspy targets and edge cases', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/');
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('follows the window when the document is the target', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    sized(document.documentElement);
    render(<Spy targetRef={{ current: document }} smooth={false} />);
    offsetSections();

    fireEvent.click(link('usage'));
    expect(scrollTo).toHaveBeenCalledWith({ top: 300, left: 0, behavior: 'auto' });

    document.documentElement.scrollTop = 620;
    fireEvent.scroll(document);
    expect(activeLinks()).toEqual(['api link']);

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 310 });
    fireEvent.scroll(document);
    expect(activeLinks()).toEqual(['usage link']);

    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
    document.documentElement.scrollTop = 0;
  });

  it('measures and scrolls the scroll-area viewport inside the target', () => {
    const container = document.createElement('div');
    const viewport = sized(document.createElement('div'));
    viewport.setAttribute('data-slot', 'scroll-area-viewport');
    container.append(viewport);
    document.body.append(container);
    const scrollTo = vi.spyOn(viewport, 'scrollTo');
    render(<Spy targetRef={{ current: container }} />);
    offsetSections();

    fireEvent.click(link('api'));
    expect(scrollTo).toHaveBeenCalledWith({ top: 600, left: 0, behavior: 'smooth' });

    viewport.scrollTop = 300;
    fireEvent.scroll(viewport);
    expect(activeLinks()).toEqual(['usage link']);

    container.remove();
  });

  it('highlights a clicked anchor without scrolling when there is no scroll target', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<Spy />);
    act(() => vi.advanceTimersByTime(100));

    fireEvent.click(link('usage'));
    fireEvent.scroll(document);

    expect(activeLinks()).toEqual(['usage link']);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not scroll the window for a target that is another document', () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const other = document.implementation.createHTMLDocument('other');
    const targetRef: TargetRef = { current: other };
    render(<Spy targetRef={targetRef} />);
    offsetSections();
    act(() => vi.advanceTimersByTime(100));

    fireEvent.click(link('usage'));

    expect(activeLinks()).toEqual(['usage link']);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('ignores scrolling that happens outside the target', () => {
    const target = sized(document.createElement('div'));
    const onUpdate = vi.fn();
    render(<Spy targetRef={{ current: target }} onUpdate={onUpdate} />);

    fireEvent.scroll(document);

    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('lets an anchor override the offset for both scrolling and highlighting', () => {
    const target = sized(document.createElement('div'));
    document.body.append(target);
    const scrollTo = vi.spyOn(target, 'scrollTo');
    render(<Spy targetRef={{ current: target }} />);
    offsetSections();
    link('usage').setAttribute('data-scrollspy-offset', '100');

    fireEvent.click(link('usage'));
    expect(scrollTo).toHaveBeenCalledWith({ top: 200, left: 0, behavior: 'smooth' });

    target.scrollTop = 210;
    fireEvent.scroll(target);
    expect(activeLinks()).toEqual(['usage link']);

    target.remove();
  });

  it('skips anchors that name no section and clicks on anchors that lost their id', () => {
    const target = sized(document.createElement('div'));
    document.body.append(target);
    const scrollTo = vi.spyOn(target, 'scrollTo');
    const onUpdate = vi.fn();
    render(
      <Spy
        targetRef={{ current: target }}
        anchors={['', 'missing', 'intro']}
        onUpdate={onUpdate}
      />,
    );
    offsetSections();

    fireEvent.scroll(target);
    expect(onUpdate).toHaveBeenLastCalledWith('intro');
    onUpdate.mockClear();

    fireEvent.click(link('missing'));
    link('intro').removeAttribute('data-scrollspy-anchor');
    fireEvent.click(screen.getByRole('link', { name: 'intro link' }));

    expect(scrollTo).not.toHaveBeenCalled();
    expect(onUpdate).not.toHaveBeenCalled();
    target.remove();
  });

  it('does nothing when there are no anchors', () => {
    const target = sized(document.createElement('div'));
    document.body.append(target);
    const onUpdate = vi.fn();
    render(<Spy targetRef={{ current: target }} anchors={[]} onUpdate={onUpdate} />);

    fireEvent.scroll(target);

    expect(onUpdate).not.toHaveBeenCalled();
    target.remove();
  });

  it('ignores a URL hash that names no anchor', () => {
    window.history.replaceState({}, '', '/#nowhere');
    render(<Spy />);

    act(() => vi.advanceTimersByTime(100));

    expect(activeLinks()).toEqual([]);
    expect(window.location.hash).toBe('#nowhere');
  });

  it('handles one click once, however often it has re-rendered', () => {
    const onUpdate = vi.fn();
    const { rerender, unmount } = render(<Spy onUpdate={(id) => onUpdate(id)} />);
    rerender(<Spy onUpdate={(id) => onUpdate(id)} />);
    rerender(<Spy onUpdate={(id) => onUpdate(id)} />);

    fireEvent.click(link('usage'));
    expect(onUpdate).toHaveBeenCalledTimes(1);

    const anchor = link('api');
    unmount();
    fireEvent.click(anchor);
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});
