// Reproducible from the account UUID for a support investigation.
// Never send a full phone number, contact details or a bearer token to the player.
export function viewerMark(userId, phone) {
  const account = parseInt(userId.replaceAll('-', '').slice(0, 10), 16);
  const digits = (phone || '').replace(/\D/g, '');
  return (
    'ID ' +
    String(account).padStart(12, '0') +
    (digits.length === 4 || digits.length >= 8 ? ' · ••' + digits.slice(-4) : '')
  );
}
