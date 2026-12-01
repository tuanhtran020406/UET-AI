import { authenticator } from 'otplib';

const TOTP_ISSUER = 'UET AI Core Portal';

// Create an isolated authenticator instance with a +/-1 step clock-skew window
const totpAuthenticator = authenticator.create({
  ...authenticator.allOptions(),
  window: 1,
});

/**
 * Generates a new Base32 TOTP secret compatible with Google Authenticator / Authy.
 */
export function generateTotpSecret(): string {
  return totpAuthenticator.generateSecret();
}

/**
 * Builds an otpauth:// URL for QR provisioning.
 */
export function buildTotpOtpAuthUrl(username: string, secret: string): string {
  return totpAuthenticator.keyuri(username, TOTP_ISSUER, secret);
}

/**
 * Verifies a 6-digit TOTP token against a Base32 secret.
 */
export function verifyTotpCode(secret: string, token: string): boolean {
  const cleaned = token.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleaned)) {
    return false;
  }
  return totpAuthenticator.verify({ token: cleaned, secret });
}
