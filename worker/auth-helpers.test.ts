import { describe, expect, it } from 'vitest';
import { regNumberFromEmail } from './auth-helpers';

describe('regNumberFromEmail', () => {
  it('uppercases the local part of a college email', () => {
    expect(regNumberFromEmail('bl.sc.u4cse24001@bl.students.amrita.edu')).toBe('BL.SC.U4CSE24001');
  });

  it('keeps dots and digits as they are apart from case', () => {
    expect(regNumberFromEmail('bl.ae.u4ece23002@bl.students.amrita.edu')).toBe('BL.AE.U4ECE23002');
  });

  it('returns null when there is no local part', () => {
    expect(regNumberFromEmail('@bl.students.amrita.edu')).toBeNull();
  });
});
