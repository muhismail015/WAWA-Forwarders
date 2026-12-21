export type ScheduleStatus =
  | "pending"
  | "processing"
  | "posted"
  | "failed"
  | "cancelled";
// "audio" = pesan suara (voice note), "link" = lagu dari link YouTube/Spotify
export type MediaType = "image" | "video" | "audio" | "poll" | "link" | "none";

export interface PollInput {
  question: string;
  options: string[];
  multiple: boolean;
}

export interface ScheduleDoc {
  id: string;
  uid: string;
  channelJid: string;
  text: string;
  mediaType: MediaType;
  mediaUrl: string | null;
  mediaKey: string | null;
  poll?: PollInput | null;
  scheduledAt: number;
  status: ScheduleStatus;
  errorMessage: string | null;
  retryCount: number;
  postedAt: number | null;
  createdAt: number;
  updatedAt: number;
  createdBy: string | null;
  createdByName?: string | null;
  createdByPhoto?: string | null;
  processedBy?: string;
}

export type CreateScheduleInput = Pick<
  ScheduleDoc,
  | "channelJid"
  | "text"
  | "mediaType"
  | "mediaUrl"
  | "mediaKey"
  | "poll"
  | "scheduledAt"
  | "createdBy"
>;
