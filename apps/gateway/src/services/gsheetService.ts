import { google } from "googleapis";
import { decodeBase64Json } from "../config/env.js";

type GoogleAuth = InstanceType<typeof google.auth.GoogleAuth>;

// undefined = belum dicoba, null = kredensial tidak tersedia (fitur non-aktif)
let auth: GoogleAuth | null | undefined;

function getAuth(): GoogleAuth | null {
  if (auth !== undefined) return auth;

  const credentials = decodeBase64Json<Record<string, string>>(
    process.env.GOOGLE_SA_CREDENTIALS_B64,
    "GOOGLE_SA_CREDENTIALS_B64",
  );

  if (!credentials) {
    console.warn(
      "⚠️ GOOGLE_SA_CREDENTIALS_B64 kosong, pembacaan Google Sheet (eduwisata) non-aktif",
    );
    auth = null;
    return auth;
  }

  auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
  return auth;
}

export async function getSheetRows(spreadsheetId: string, range: string) {
  try {
    const client = getAuth();
    if (!client) return [];

    const sheets = google.sheets({ version: "v4", auth: client });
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
