import { describe, it, expect } from 'vitest';
import { friendlyAuthError } from '../auth-messages';

describe('friendlyAuthError', () => {
  it('explains the built-in email rate limit', () => {
    expect(friendlyAuthError('email rate limit exceeded')).toMatch(/too many sign-in emails/i);
    expect(friendlyAuthError('Too many requests')).toMatch(/too many sign-in emails/i);
  });

  it('explains mail send failures', () => {
    expect(friendlyAuthError('Failed to make POST request to .../magiclink')).toMatch(
      /could not send the sign-in email/i
    );
  });

  it('explains wrong password', () => {
    expect(friendlyAuthError('Invalid login credentials')).toBe('Wrong email or password.');
  });

  it('explains unconfirmed email', () => {
    expect(friendlyAuthError('Email not confirmed')).toMatch(/confirm your email first/i);
  });

  it('explains short passwords', () => {
    expect(friendlyAuthError('Password should be at least 6 characters.')).toMatch(/too short/i);
  });

  it('flags invalid email input', () => {
    expect(friendlyAuthError('Unable to validate email address: invalid format')).toMatch(
      /email address looks invalid/i
    );
  });

  it('passes through unknown errors unchanged', () => {
    expect(friendlyAuthError('Something odd happened')).toBe('Something odd happened');
  });
});

