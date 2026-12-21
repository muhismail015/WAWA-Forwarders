export type ScheduleStatus =
  | "pending"
  | "processing"
  | "posted"
  | "failed"
  | "cancelled";
export type MediaType = "image" | "video" | "none";

export interface ScheduleDoc {
  id: string;
  uid: string;
  channelJid: string;
  text: string;
  mediaType: MediaType;
  mediaUrl: string | null;
  mediaKey: string | null;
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
  | "scheduledAt"
  | "createdBy"
>;
