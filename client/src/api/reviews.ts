import { apiClient } from "./client";

export interface Review {
  _id: string;
  order: string;
  rating: number;
  comment: string;
  createdAt: string;
  buyer?: { _id: string; name?: string };
}

export interface ReviewSummary {
  average: number;
  count: number;
  distribution: Record<"1" | "2" | "3" | "4" | "5", number>;
}

export interface MyReviews {
  summary: ReviewSummary;
  reviews: Review[];
}

export interface CreateReviewInput {
  orderId: string;
  rating: number;
  comment?: string;
}

export async function createReview(input: CreateReviewInput) {
  const res = await apiClient.post<{ ok: boolean; review: Review }>(
    "/api/reviews",
    input
  );
  return res.data.review;
}

export async function getOrderReview(orderId: string) {
  const res = await apiClient.get<{ ok: boolean; review: Review | null }>(
    `/api/reviews/order/${orderId}`
  );
  return res.data.review;
}

export async function listMyReviews(): Promise<MyReviews> {
  const res = await apiClient.get<{ ok: boolean } & MyReviews>(
    "/api/reviews/me"
  );
  return { summary: res.data.summary, reviews: res.data.reviews };
}

// Buyers can retract their own review (server enforces a 24h window).
export async function deleteReview(id: string) {
  await apiClient.delete<{ ok: boolean }>(`/api/reviews/${id}`);
}
