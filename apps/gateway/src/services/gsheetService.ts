import { google } from "googleapis";
import path from "path";

const CREDENTIALS_PATH = path.join(
  process.cwd(),
  "src",
  "config",
  "saung-kampung-sawah-gsheet.json",
);

const auth = new google.auth.GoogleAuth({
  keyFile: CREDENTIALS_PATH,
  scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
});

export async function getSheetRows(spreadsheetId: string, range: string) {
  try {
    const sheets = google.sheets({ version: "v4", auth });
    const response = await sheets.spreadsheets.values.get({
      spreadsheetId,
      range,
    });
    return response.data.values || [];
  } catch (error) {
    console.error("❌ Error fetching Google Sheet rows:", error);
    return [];
  }
}
