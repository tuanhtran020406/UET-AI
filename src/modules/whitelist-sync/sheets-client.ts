import { google } from 'googleapis';
import { getServerEnv } from '@/lib/env';

const SHEETS_READONLY_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly';

/**
 * Fetches raw cell rows from the private Google Sheets member whitelist
 * using a read-only Google Service Account JWT.
 */
export async function fetchPrivateSheetRows(): Promise<string[][]> {
  const env = getServerEnv();
  const missingVars: string[] = [];

  if (!env.GOOGLE_SERVICE_ACCOUNT_EMAIL) {
    missingVars.push('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  }
  if (!env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY) {
    missingVars.push('GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY');
  }
  if (!env.GOOGLE_SHEETS_ID) {
    missingVars.push('GOOGLE_SHEETS_ID');
  }

  if (missingVars.length > 0) {
    throw new Error(
      `Google Sheets whitelist sync is not configured: missing ${missingVars.join(', ')}`,
    );
  }

  const privateKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY!.replace(/\\n/g, '\n');

  const auth = new google.auth.JWT({
    email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL!,
    key: privateKey,
    scopes: [SHEETS_READONLY_SCOPE],
  });

  const sheets = google.sheets({ version: 'v4', auth });

  try {
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId: env.GOOGLE_SHEETS_ID!,
      range: env.GOOGLE_SHEETS_RANGE,
    });

    const values = response.data.values ?? [];
    return values.map((row) =>
      Array.isArray(row) ? row.map((cell) => (cell == null ? '' : String(cell))) : [],
    );
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : 'Unknown Google Sheets API error';
    const sanitizedMessage = rawMessage.split(env.GOOGLE_SHEETS_ID!).join('[REDACTED_SHEET_ID]');
    throw new Error(`Failed to fetch private Google Sheets whitelist: ${sanitizedMessage}`);
  }
}
