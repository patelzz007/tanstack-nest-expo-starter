import { fireEvent, screen } from '@testing-library/react';

/** Draws one stroke on a signature area, as a pointer of the given kind. */
export function draw(area: Element, pointerType = 'mouse', from = 10): void {
  const pointer = { pointerId: 1, isPrimary: true, pointerType, button: 0 };
  fireEvent.pointerDown(area, { ...pointer, clientX: from, clientY: 10 });
  for (const step of [1, 2, 3]) {
    fireEvent.pointerMove(area, {
      ...pointer,
      clientX: from + step * 30,
      clientY: 10 + step * 20,
    });
  }
  fireEvent.pointerUp(area, { ...pointer, clientX: from + 90, clientY: 70 });
}

export const areas = (): HTMLElement[] => screen.getAllByRole('application');

export const inked = (): number =>
  document.querySelectorAll('[data-slot="signature-pad-stroke"]').length;
