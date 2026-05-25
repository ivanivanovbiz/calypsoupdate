// src/api/appeals.ts (или "@/api/appeals")
import { baseApi } from "@/api";
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const appealsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAppeals: builder.query({
      query: (params) => ({
        url: "v1/appeals/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
    }),

    createAppeal: builder.mutation({
      query: (body) => ({
        url: "v1/appeals/",
        method: "POST",
        body,
      }),
    }),

    updateAppeal: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `v1/appeals/${id}/`,
        method: "PATCH",
        body,
      }),
    }),

    // подтверждение: ставим resolved
    payAppeal: builder.mutation({
      query: ({ id }) => ({
        url: `v1/appeals/${id}/`,
        method: "PATCH",
        body: { status: "resolved" },
      }),
    }),

    deleteAppeal: builder.mutation({
      query: (id) => ({
        url: `v1/appeals/${id}/`,
        method: "DELETE",
      }),
    }),
  }),
});

export const {
  useGetAppealsQuery,
  useCreateAppealMutation,
  useUpdateAppealMutation,
  usePayAppealMutation,
  useDeleteAppealMutation,
} = appealsApi;
