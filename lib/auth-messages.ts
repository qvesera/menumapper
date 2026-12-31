/**
 * Turns Supabase Auth error text into something a diner can act on.
 * The built-in email provider is rate limited (a couple of mails per hour),
 * which is the error people hit most while testing.
 */
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials') || m.includes('invalid credentials')) {
    return 'Wrong email or password.';
  }
  if (m.includes('email not confirmed')) {
    return 'Confirm your email first, or sign in with an email link.';
  }
  if (m.includes('rate limit') || m.includes('too many')) {
    return 'Too many sign-in emails right now (built-in email is capped at a couple per hour). Wait a few minutes or use Google sign-in.';
  }
  if (
    m.includes('unable to send') ||
    m.includes('error sending') ||
    m.includes('failed to make post request')
  ) {
    return 'Could not send the sign-in email — the mail provider refused it. Try again later or use Google sign-in.';
  }
  if (m.includes('invalid email') || m.includes('unable to validate email')) {
    return 'That email address looks invalid.';
  }
  if (m.includes('password should be')) {
    return 'That password is too short (minimum 6 characters).';
  }
  return message;
}

