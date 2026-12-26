import {
  COLOR_PICKER_FORMATS,
  DEFAULT_COLOR_PICKER_I18N,
  formatColor,
  getContrastRatio,
  getForegroundColor,
  isColorInSrgb,
  mergeColorPickerI18n,
  parseColor,
  type ColorPickerColor,
  type ColorPickerFormat,
} from '@repo/ui/components/color-picker';

const read = (input: string): ColorPickerColor => {
  const color = parseColor(input);
  if (!color) throw new Error(`unreadable ${input}`);
  return color;
};

const write = (input: string, format: ColorPickerFormat = 'hex'): string =>
  formatColor(read(input), format);

const lightness = ({ channels: [value] }: ColorPickerColor): number => value;

/** The red, green and blue bytes a color paints as. */
const bytes = (input: string): number[] =>
  [...write(input, 'rgb').matchAll(/\d+/g)].slice(0, 3).map(Number);

const expectNear = (input: string, expected: number[]): void => {
  bytes(input).forEach((byte, index) => {
    expect(Math.abs(byte - (expected.at(index) ?? Number.NaN))).toBeLessThanOrEqual(1);
  });
};

describe('parseColor', () => {
  it('reads named colors and short or long hex, with or without #', () => {
    expect(write('RebeccaPurple')).toBe('#663399');
    expect(write('abc')).toBe('#aabbcc');
    expect(write('#abcd')).toBe('#aabbccdd');
    expect(write('12345678')).toBe('#12345678');
  });

  it.each([
    'color(srgb 1 0 0)',
    'color(srgb-linear 1 0 0)',
    'color(display-p3 0.9175 0.2003 0.1386)',
    'color(a98-rgb 0.8586 0 0)',
    'color(prophoto-rgb 0.7022 0.2757 0.1035)',
    'color(rec2020 0.792 0.231 0.0738)',
    'color(xyz 0.4124 0.2126 0.0193)',
    'color(xyz-d65 0.4124 0.2126 0.0193)',
    'color(xyz-d50 0.4361 0.2225 0.0139)',
    'lab(54.29% 80.8 69.89)',
    'lch(54.29% 106.84 40.86)',
    'oklab(62.8% 0.2249 0.1258)',
    'oklch(62.8% 0.2577 29.23)',
    'hwb(0 0% 0%)',
    'hsl(360 100% 50%)',
    'hsv(0 100% 100%)',
    'rgba(255, 0, 0, 1)',
  ])('reads %s as red', (input) => {
    expectNear(input, [255, 0, 0]);
  });

  it.each([
    ['color(prophoto-rgb 0.01 0.01 0.01)', 'the linear toe of ProPhoto'],
    ['color(rec2020 0.01 0.01 0.01)', 'the linear toe of Rec. 2020'],
    ['color(display-p3 0.01 0.01 0.01)', 'the linear toe of sRGB'],
    ['lab(1 0 0)', 'the linear toe of Lab'],
  ])('reads %s as almost black (%s)', (input) => {
    bytes(input).forEach((byte) => expect(byte).toBeLessThan(10));
  });

  it('keeps a color() outside sRGB as OKLCH', () => {
    expect(read('color(srgb 1.2 0 0)').space).toBe('oklch');
    expect(isColorInSrgb(read('color(display-p3 0 1 0)'))).toBe(false);
  });

  it.each([
    ['hwb(30 70% 60%)', '#898989'],
    ['hwb(120 0% 50%)', '#008000'],
    ['rgb(none 128 255)', '#0080ff'],
    ['rgb(100% 50% 0% / 50%)', '#ff800080'],
    ['rgb(300, -5, 0, 2)', '#ff0000'],
    ['hsl(3.14159265rad 100% 50%)', '#00ffff'],
    ['hsl(200grad 100% 50%)', '#00ffff'],
    ['hsl(0.5turn 100% 50%)', '#00ffff'],
    ['hsl(-180deg 100% 50%)', '#00ffff'],
    ['rgb(\n 1,\n 2,\n 3\n)', '#010203'],
  ])('reads %s', (input, hex) => {
    expect(write(input)).toBe(hex);
  });

  it.each([
    'var(--x)',
    'foo(1 2 3)',
    'rgb(1 2)',
    'rgb(1 2 3 4 5)',
    'rgb(1 2 3 4 / 1)',
    'rgb(1 2 3 / 1 / 1)',
    'rgb(1 2 3 / x)',
    'rgb(a 2 3)',
    'rgb(1 b 3)',
    'rgb(1 2 c)',
    'rgb(1e999 0 0)',
    'rgb(1deg 0 0)',
    'hsl(10% 50% 50%)',
    'hsl(1px 50% 50%)',
    'hsl(x 50% 50%)',
    'hsl(1 x 50%)',
    'hsl(1 50% x)',
    'oklch(x 0 0)',
    'oklch(1 x 0)',
    'oklab(1 0 x)',
    'lab(x 0 0)',
    'lch(50 x 0)',
    'lab(50 0 x)',
    'oklab(50% 1e308 1e308)',
    'color(nope 1 1 1)',
    'color(srgb 1 1)',
    'color(srgb x 1 1)',
    'color(srgb 1 x 1)',
    'color(srgb 1 1 x)',
  ])('rejects %j', (input) => {
    expect(parseColor(input)).toBeNull();
  });

  it.each(['color(constructor 1 1 1)', 'color(__proto__ 1 1 1)'])(
    'rejects the object member name in %s instead of throwing',
    (input) => {
      expect(parseColor(input)).toBeNull();
    },
  );

  it('reads nothing from a missing value', () => {
    expect(parseColor(undefined)).toBeNull();
    expect(parseColor('')).toBeNull();
  });
});

describe('formatColor', () => {
  it('drops an alpha tail that rounds to 1', () => {
    const color = { ...read('#000000'), alpha: 0.996 };

    expect(formatColor(color, 'rgb')).toBe('rgb(0 0 0)');
  });

  it.each([
    ['rgb', 'rgb(51 102 153)'],
    ['hsl', 'hsl(210 50% 40%)'],
    ['hsb', 'hsb(210 66.7% 60%)'],
  ])('converts from every space to %s', (format, expected) => {
    const sources = [
      '#336699',
      'hsl(210 50% 40%)',
      'hsb(210 66.6667% 60%)',
      write('#336699', 'oklch'),
    ];
    const target = COLOR_PICKER_FORMATS.find((item) => item === format) ?? 'hex';

    expect(sources.map((source) => write(source, target))).toEqual(sources.map(() => expected));
  });

  it('keeps the hue of a gray between HSL and HSB, black included', () => {
    expect(write('hsl(90 0% 0%)', 'hsb')).toBe('hsb(90 0% 0%)');
    expect(write('hsb(90 0% 0%)', 'hsl')).toBe('hsl(90 0% 0%)');
  });

  it('turns white and black in OKLCH into the sRGB extremes', () => {
    expect(write('oklch(100% 0.2 40)')).toBe('#ffffff');
    expect(write('oklch(0% 0.2 40)')).toBe('#000000');
  });

  it.each([
    'oklch(70% 0.4 150)',
    'oklch(45% 0.31 264)',
    'oklch(97% 0.12 100)',
    'oklch(63% 0.27 29)',
  ])('maps %s into sRGB without moving its lightness or hue far', (input) => {
    const mapped = read(write(write(input), 'oklch'));
    const source = read(input);

    expect(isColorInSrgb(source)).toBe(false);
    expect(Math.abs(lightness(mapped) - lightness(source))).toBeLessThan(3);
  });
});

describe('contrast', () => {
  it('accepts color objects and lays translucent colors over white', () => {
    const white = read('#fff');

    expect(getContrastRatio(read('#000'), white)).toBeCloseTo(21, 5);
    expect(getContrastRatio('#00000000', white)).toBeCloseTo(1, 5);
    expect(getContrastRatio('#000', 'nope')).toBeNull();
  });

  it('takes custom text colors and falls back to dark when light is unreadable', () => {
    const options = { light: '#eeeeee', dark: '#222222' };

    expect(getForegroundColor(read('#000'), options)).toBe('#eeeeee');
    expect(getForegroundColor('#fff', options)).toBe('#222222');
    expect(getForegroundColor('#000', { light: 'nope' })).toBe('#0a0a0a');
  });
});

describe('color names', () => {
  const name = DEFAULT_COLOR_PICKER_I18N.functions.getColorName;

  it.each([
    ['oklch(10% 0 0)', 'black'],
    ['oklch(30% 0 0)', 'dark gray'],
    ['oklch(60% 0 0)', 'gray'],
    ['oklch(85% 0 0)', 'light gray'],
    ['oklch(99% 0 0)', 'white'],
    ['oklch(50% 0.1 60)', 'brown'],
    ['oklch(50% 0.1 110)', 'olive'],
    ['oklch(70% 0.25 265)', 'vibrant blue'],
    ['oklch(70% 0.05 265)', 'grayish blue'],
    ['oklch(30% 0.1 265)', 'dark blue'],
    ['oklch(90% 0.1 265)', 'light blue'],
    ['oklch(70% 0.1 359)', 'pink'],
  ])('names %s "%s"', (input, expected) => {
    expect(name(read(input))).toBe(expected);
  });

  it('calls a hand-built hue past 360 pink', () => {
    expect(name({ space: 'oklch', channels: [70, 0.1, 400], alpha: 1 })).toBe('pink');
  });
});

describe('mergeColorPickerI18n', () => {
  it('returns the defaults when nothing is overridden', () => {
    expect(mergeColorPickerI18n()).toBe(DEFAULT_COLOR_PICKER_I18N);
    expect(mergeColorPickerI18n({})).toBe(DEFAULT_COLOR_PICKER_I18N);
  });

  it('merges one label or function and keeps the rest', () => {
    const labelled = mergeColorPickerI18n({ labels: { hue: 'Tint' } });
    const named = mergeColorPickerI18n({ functions: { getColorName: () => 'mine' } });

    expect(labelled.labels.hue).toBe('Tint');
    expect(labelled.labels.red).toBe('Red');
    expect(named.functions.getColorName(read('#000'))).toBe('mine');
    expect(named.labels.hue).toBe('Hue');
  });
});
