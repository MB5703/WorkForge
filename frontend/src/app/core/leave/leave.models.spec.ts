import { describe, expect, it } from 'vitest';
import { countWorkingDays } from './leave.models';

describe('countWorkingDays', () => {
  it('counts Mon-Fri only', () => {
    // Mon 2027-02-01 .. Sun 2027-02-07
    expect(countWorkingDays('2027-02-01', '2027-02-07', false)).toBe(5);
  });

  it('returns 0 for a weekend-only range', () => {
    expect(countWorkingDays('2027-02-06', '2027-02-07', false)).toBe(0);
  });

  it('returns 0.5 for a half day on a working day, 0 on a weekend', () => {
    expect(countWorkingDays('2027-02-01', '2027-02-01', true)).toBe(0.5);
    expect(countWorkingDays('2027-02-06', '2027-02-06', true)).toBe(0);
  });

  it('returns 0 for missing or reversed dates', () => {
    expect(countWorkingDays('', '', false)).toBe(0);
    expect(countWorkingDays('2027-02-03', '2027-02-01', false)).toBe(0);
  });
});
