// Match the backend BCrypt byte limit, including Unicode passwords.
export function passwordPolicyError(password: string): string | null {
  if ([...password].length < 8 || new TextEncoder().encode(password).length > 72 ||
      !/\p{L}/u.test(password) || !/\p{Nd}/u.test(password)) {
    return 'Use at least 8 characters, including a letter and a number, with at most 72 UTF-8 bytes.';
  }
  return null;
}
