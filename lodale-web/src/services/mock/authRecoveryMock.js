export async function requestPasswordReset(email) {
  return {
    ok: true,
    email,
    sentAt: new Date().toISOString(),
  };
}

export async function completePasswordReset({ token, newPassword }) {
  if (!token || !newPassword) {
    throw new Error("Reset token and new password are required.");
  }
  return {
    ok: true,
    resetAt: new Date().toISOString(),
  };
}
