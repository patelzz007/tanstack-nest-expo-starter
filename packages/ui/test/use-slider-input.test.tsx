import { useSliderInput } from '@repo/ui/hooks/use-slider-input';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';

const setup = () =>
  renderHook(() => useSliderInput({ minValue: 0, maxValue: 100, initialValue: [20, 80] }));

const Field = () => {
  const { inputValues, sliderValues, handleInputChange } = useSliderInput({
    minValue: 0,
    maxValue: 100,
    initialValue: [20, 80],
  });
  const [min, max] = inputValues;
  return (
    <>
      <input aria-label="Min" value={min} onChange={(event) => handleInputChange(event, 0)} />
      <input aria-label="Max" value={max} onChange={(event) => handleInputChange(event, 1)} />
      <output>{sliderValues.join('-')}</output>
    </>
  );
};

describe('useSliderInput', () => {
  it('starts with the slider and inputs in step', () => {
    const { result } = setup();

    expect(result.current.sliderValues).toEqual([20, 80]);
    expect(result.current.inputValues).toEqual([20, 80]);
  });

  it('mirrors slider movement into the inputs', () => {
    const { result } = setup();

    act(() => result.current.handleSliderChange([30, 60]));

    expect(result.current.sliderValues).toEqual([30, 60]);
    expect(result.current.inputValues).toEqual([30, 60]);
  });

  it('holds typed text back from the slider until validated, ignoring non-numbers', () => {
    render(<Field />);
    const input = screen.getByRole('textbox', { name: 'Max' });

    fireEvent.change(input, { target: { value: '55' } });
    expect(input).toHaveValue('55');
    expect(screen.getByRole('status')).toHaveTextContent('20-80');

    fireEvent.change(input, { target: { value: 'abc' } });
    expect(input).toHaveValue('55');
  });

  it('keeps the other input while one is typed in', () => {
    render(<Field />);

    fireEvent.change(screen.getByRole('textbox', { name: 'Min' }), { target: { value: '35' } });

    expect(screen.getByRole('textbox', { name: 'Min' })).toHaveValue('35');
    expect(screen.getByRole('textbox', { name: 'Max' })).toHaveValue('80');
  });

  const clamps: [index: 0 | 1, value: number, expected: [number, number]][] = [
    [0, -10, [0, 80]],
    [0, 90, [80, 80]],
    [0, 40, [40, 80]],
    [1, 500, [20, 100]],
    [1, 5, [20, 20]],
    [1, 70, [20, 70]],
  ];

  it.each(clamps)('clamps thumb %i set to %i', (index, value, expected) => {
    const { result } = setup();

    act(() => result.current.validateAndUpdateValue(value, index));

    expect(result.current.sliderValues).toEqual(expected);
    expect(result.current.inputValues).toEqual(expected);
  });
});
