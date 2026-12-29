// JWT utilities (stub for now)

export function generateMatchToken(matchId: string): string {
  // STUB: In production, generate a real JWT token
  // For now, just return a simple base64 encoded string
  const payload = {
    matchId,
    timestamp: Date.now(),
    type: 'match_token',
  };

  return Buffer.from(JSON.stringify(payload)).toString('base64');
}

export function validateMatchToken(token: string): boolean {
  // STUB: In production, validate JWT signature
  try {
    const decoded = Buffer.from(token, 'base64').toString('utf-8');
    const payload = JSON.parse(decoded);
    return payload.type === 'match_token';
  } catch (error) {
    return false;
  }
}
