import { describe, expect, it } from 'vitest';

import { compare } from '../src/counts.ts';

describe('compare', () => {
  it('reports nothing when the counts match', () => {
    expect(compare({ 'a.ts': { cast: 2 } }, { 'a.ts': { cast: 2 } })).toEqual({
      increased: [],
      decreased: [],
    });
  });

  it('treats every count in a new file as an increase', () => {
    expect(compare({}, { 'new.ts': { cast: 1 } }).increased).toEqual(['new.ts cast: 0 -> 1']);
  });

  it('reports fixed and deleted files as decreases', () => {
    expect(compare({ 'a.ts': { cast: 2 }, 'gone.ts': { in: 1 } }, { 'a.ts': { cast: 1 } })).toEqual(
      {
        increased: [],
        decreased: ['a.ts cast: 2 -> 1', 'gone.ts in: 1 -> 0'],
      },
    );
  });
});
