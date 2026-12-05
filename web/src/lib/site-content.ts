import { apiClient } from "@/lib/api-client";

export interface SiteContentResponse {
  key: string;
  content: string | null;
  updatedAt: string | null;
}

/** Public read. Returns null content when nothing was saved yet. */
export async function getSiteContent(
  key: string,
): Promise<SiteContentResponse> {
  const { data } = await apiClient.get<SiteContentResponse>(
    `/site-content/${encodeURIComponent(key)}`,
  );
  return data;
}

/** Admin only. */
export async function updateSiteContent(
  key: string,
  content: string,
): Promise<SiteContentResponse> {
  const { data } = await apiClient.put<SiteContentResponse>(
    `/site-content/${encodeURIComponent(key)}`,
    { content },
  );
  return data;
}
