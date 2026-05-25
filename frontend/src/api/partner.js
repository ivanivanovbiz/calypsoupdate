import { baseApi } from "./index";
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const partnerApi = baseApi.injectEndpoints({
  tagTypes: ["Partner", "Partners", "PartnerTransactions", "AdminPartnerTransactions"],
  endpoints: (builder) => ({
    getPartnerMe: builder.query({
      query: () => "v1/partner/me/",
      providesTags: ["Partner"],
    }),
    getPartnerTransactions: builder.query({
      query: (params) => ({
        url: "v1/partner/transactions/",
        params,
      }),
      providesTags: ["PartnerTransactions"],
    }),
    getAdminPartnerTransactions: builder.query({
      query: (params) => ({
        url: "v1/admin/partner-transactions/",
        params,
      }),
      providesTags: ["AdminPartnerTransactions"],
    }),

    /* Admin endpoints */
    getAdminPartners: builder.query({
      query: (params) => ({
        url: "v1/admin/partners/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["Partners"],
    }),
    createAdminPartner: builder.mutation({
      query: (body) => ({
        url: "v1/admin/partners/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Partners"],
    }),
    updateAdminPartner: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `v1/admin/partners/${id}/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Partners"],
    }),
    deleteAdminPartner: builder.mutation({
      query: (id) => ({
        url: `v1/admin/partners/${id}/`,
        method: "DELETE",
      }),
      invalidatesTags: ["Partners"],
    }),

    /* Partner Methods Admin */
    getAdminPartnerMethods: builder.query({
      query: (params) => ({
        url: "v1/admin/partner-methods/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["PartnerMethods"],
    }),
    createAdminPartnerMethod: builder.mutation({
      query: (body) => ({
        url: "v1/admin/partner-methods/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["PartnerMethods"],
    }),
    updateAdminPartnerMethod: builder.mutation({
      query: ({ id, ...body }) => ({
        url: `v1/admin/partner-methods/${id}/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["PartnerMethods"],
    }),
    deleteAdminPartnerMethod: builder.mutation({
      query: (id) => ({
        url: `v1/admin/partner-methods/${id}/`,
        method: "DELETE",
      }),
      invalidatesTags: ["PartnerMethods"],
    }),

    getMethodTypes: builder.query({
      query: () => "v1/method-types/",
      providesTags: ["MethodTypes"],
    }),
  }),
});

export const {
  useGetPartnerMeQuery,
  useGetPartnerTransactionsQuery,
  useGetAdminPartnerTransactionsQuery,
  // Admin
  useGetAdminPartnersQuery,
  useCreateAdminPartnerMutation,
  useUpdateAdminPartnerMutation,
  useDeleteAdminPartnerMutation,
  // Partner Methods Admin
  useGetAdminPartnerMethodsQuery,
  useCreateAdminPartnerMethodMutation,
  useUpdateAdminPartnerMethodMutation,
  useDeleteAdminPartnerMethodMutation,
  // Common
  useGetMethodTypesQuery,
} = partnerApi;
