/** A Pakistani mobile number typed in any usual way, as +923001234567. */
export function fullPhone(text: string): string | null {
  const digits = text.replace(/\D/g, '').replace(/^(0092|92|0)/, '');
  return /^3\d{9}$/.test(digits) ? `+92${digits}` : null;
}

/** "+92 300 123 4567". */
export function nicePhone(phone: string): string {
  const match = /^\+92(\d{3})(\d{3})(\d{4})$/.exec(phone);
  // The marks keep the number in order inside Urdu text.
  return match ? `\u2066+92 ${match[1]} ${match[2]} ${match[3]}\u2069` : phone;
}
