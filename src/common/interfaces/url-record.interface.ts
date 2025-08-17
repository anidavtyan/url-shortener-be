export interface UrlRecord {
  id: string | number;
  slug: string;
  targetUrl: string;
  createdAt?: Date | string;
  hits?: number;
}
