import type {
  RequestDecision,
  ReviewAccess,
  ReviewDecision,
  ReviewDetail,
  ReviewerRequest,
  ReviewerRequestInput,
  ReviewItem,
  ReviewQueue,
} from "@shared/schemas/review";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useAuth } from "../../lib/auth";

export const reviewKeys = {
  all: ["review"] as const,
  access: () => [...reviewKeys.all, "access"] as const,
  queue: (status: ReviewItem["status"]) =>
    [...reviewKeys.all, "queue", status] as const,
  detail: (id: string) => [...reviewKeys.all, "detail", id] as const,
  requests: () => [...reviewKeys.all, "requests"] as const,
};

/**
 * Whether the person may review (and grant), and their own request to:
 * decides what the collection page and the review screen offer.
 */
export function useReviewAccess() {
  const { user } = useAuth();
  return useQuery({
    queryKey: reviewKeys.access(),
    queryFn: () => api<ReviewAccess>("/api/review/access"),
    enabled: !!user,
    staleTime: 60_000,
  });
}

/** The reports with this status, a page at a time. */
export function useReviewQueue(status: ReviewItem["status"], enabled: boolean) {
  return useInfiniteQuery({
    queryKey: reviewKeys.queue(status),
    queryFn: ({ pageParam }) =>
      api<ReviewQueue>(
        `/api/review?${new URLSearchParams({
          status,
          ...(pageParam ? { cursor: pageParam } : {}),
        }).toString()}`,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.next,
    enabled,
  });
}

/** One report, with the reports of the same tree. */
export function useReviewDetail(id: string | null) {
  return useQuery({
    queryKey: reviewKeys.detail(id ?? ""),
    queryFn: () => api<ReviewDetail>(`/api/review/${id}`),
    enabled: id !== null,
  });
}

/** Approve or reject a report; refreshes the queues and the report. */
export function useDecide() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: ReviewDecision }) =>
      api<ReviewItem>(`/api/review/${id}`, { method: "POST", body: decision }),
    onSettled: (_data, _error, { id }) => {
      void queryClient.invalidateQueries({ queryKey: reviewKeys.detail(id) });
      void queryClient.invalidateQueries({
        queryKey: [...reviewKeys.all, "queue"],
      });
    },
  });
}

/** Ask to become a reviewer. */
export function useRequestReviewer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ReviewerRequestInput) =>
      api("/api/review/requests", { method: "POST", body: input }),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: reviewKeys.access() }),
  });
}

/** Open requests to become a reviewer, for the Hasadna's people. */
export function useReviewerRequests(enabled: boolean) {
  return useQuery({
    queryKey: reviewKeys.requests(),
    queryFn: () => api<ReviewerRequest[]>("/api/review/requests"),
    enabled,
  });
}

export function useDecideRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: RequestDecision }) =>
      api(`/api/review/requests/${id}`, { method: "POST", body: decision }),
    onSettled: () =>
      void queryClient.invalidateQueries({ queryKey: reviewKeys.requests() }),
  });
}
