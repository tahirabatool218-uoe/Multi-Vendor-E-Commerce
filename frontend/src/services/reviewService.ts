import api from "./api";

export type ReviewStatus = "pending" | "approved" | "rejected";
export interface Review {
  _id: string;
  rating: number;
  comment: string;
  createdAt: string;
  status?: ReviewStatus;
  user?: { name: string; email?: string } | null;
  product?: { _id: string; name: string } | null;
}
export interface ReviewPage { items: Review[]; total: number; pages: number; breakdown?: { stars: number; count: number }[] }
export interface MyProductReview { review: Review | null; canReview: boolean; reason: string }

const path = (id: string) => `/reviews/product/${encodeURIComponent(id)}`;
export const fetchReviews = async (id: string, page: number) => (await api.get<ReviewPage>(path(id), { params: { page } })).data;
export const fetchMyReview = async (id: string) => (await api.get<MyProductReview>(`${path(id)}/me`)).data;
export const fetchMyReviews = async () => (await api.get<{ items: Review[] }>("/reviews/mine")).data.items;
export const submitReview = async (id: string, rating: number, comment: string) =>
  (await api.post<{ message: string }>(path(id), { rating, comment })).data.message;
export const updateReview = async (id: string, rating: number, comment: string) =>
  (await api.put<{ message: string }>(`/reviews/${id}`, { rating, comment })).data.message;
export const deleteReview = async (id: string) => (await api.delete<{ message: string }>(`/reviews/${id}`)).data.message;
export const reviewDate = (value: string) =>
  new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
