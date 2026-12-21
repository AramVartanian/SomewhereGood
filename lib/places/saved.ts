/** Shared with the client: what Your places shows for a hearted place, read fresh from Google. */
export interface SavedPlaceInfo {
  id: string;
  name: string;
  category: string | null;
  rating: number | null;
  ratingCount: number | null;
  googleMapsUri: string;
}
