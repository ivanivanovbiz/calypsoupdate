// src/api/merchantPayApi.js

import { baseApi } from './';
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const merchantPayApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Получить все заявки на вывод (для админа или мерчанта)
    getMerchantPayouts: builder.query({
      query: (params) => ({
        url: 'v1/merchant-payouts/',
        method: 'GET',
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["MerchantPayouts"],
    }),

    // Создать заявку на вывод (мерчант)
    createMerchantPayout: builder.mutation({
      query: ({ amount, merchant, wallet_address }) => ({
        url: 'v1/merchant-payouts/',
        method: 'POST',
        body: {
          amount,
          merchant,
          wallet_address,
          wallet: wallet_address,
          walletAddress: wallet_address,
        },
      }),
      invalidatesTags: ["MerchantPayouts"],
    }),

    // Подтвердить заявку (админ)
    approveMerchantPayout: builder.mutation({
      query: (payoutId) => ({
        url: `v1/merchant-payouts/${payoutId}/approve/`,
        method: 'PATCH',
      }),
      invalidatesTags: ["MerchantPayouts"],
    }),

    // Отклонить заявку (админ)
    rejectMerchantPayout: builder.mutation({
      query: ({ payoutId, admin_comment }) => ({
        url: `v1/merchant-payouts/${payoutId}/reject/`,
        method: 'PATCH',
        body: {
          admin_comment,
        },
      }),
      invalidatesTags: ["MerchantPayouts"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetMerchantPayoutsQuery,
  useCreateMerchantPayoutMutation,
  useApproveMerchantPayoutMutation,
  useRejectMerchantPayoutMutation,
} = merchantPayApi;
