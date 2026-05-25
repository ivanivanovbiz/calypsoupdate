import { baseApi } from "./index";

export const transactionsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAllTransactions: builder.query({
      query: (params = {}) => ({
        url: "v1/transactions/",
        params,
      }),
      providesTags: ["Transactions"],
    }),
    updateTransaction: builder.mutation({
      query: ({ paymentId, ...body }) => ({
        url: `v1/transactions/${paymentId}/`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Transactions"],
    }),
    resendTransactionCallback: builder.mutation({
      query: ({ paymentId, event }) => ({
        url: `v1/transactions/${paymentId}/callback/`,
        method: "POST",
        body: event ? { event } : {},
      }),
      invalidatesTags: ["Transactions"],
    }),
  }),
});

export const {
  useGetAllTransactionsQuery,
  useUpdateTransactionMutation,
  useResendTransactionCallbackMutation,
} = transactionsApi;
