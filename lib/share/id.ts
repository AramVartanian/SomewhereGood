/** Share ids are 12 URL-safe characters (72 random bits). */
export const SHARE_ID_LENGTH = 12;
const SHARE_ID = /^[A-Za-z0-9_-]{12}$/;

export function isShareId(value: string): boolean {
  return SHARE_ID.test(value);
}

export function sharePath(id: string): string {
  return `/p/${id}`;
}
