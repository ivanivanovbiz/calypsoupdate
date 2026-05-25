/*  src/api/merchants.js  */
import { baseApi } from "./index";
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const merchantsApi = baseApi.injectEndpoints({
  tagTypes: [
    "Merchants",       // список мерчантов (admin / super)
    "Methods",         // merchant methods
    "MethodTypes",     // method type directory
    "Tokens",          // API-keys
    "MyPayments",      // платежи конкретного мерчанта
    "Withdrawals",     // выводы средств конкретного мерчанта
  ],

  endpoints: (builder) => ({
    /* ════════════  MERCHANTS (admin) ════════════ */
    getMerchants: builder.query({
      query: (params) => ({
        url: "v1/merchants/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["Merchants"],
    }),

    createMerchant: builder.mutation({
      query: (body) => ({ url: "v1/merchants/", method: "POST", body }),
      invalidatesTags: ["Merchants"],
    }),

    updateMerchant: builder.mutation({
      query: ({ merchant_id, ...patch }) => ({
        url: `v1/merchants/${merchant_id}/`,
        method: "PATCH",
        body: patch,
      }),
      invalidatesTags: ["Merchants"],
    }),

    deleteMerchant: builder.mutation({
      query: (id) => ({ url: `v1/merchants/${id}/`, method: "DELETE" }),
      invalidatesTags: ["Merchants"],
    }),

    toggleMerchant: builder.mutation({
      query: (id) => ({
        url: `v1/merchants/${id}/`,
        method: "PATCH",
        body: { is_active: false },   // или true – как реализовано на бекенде
      }),
      invalidatesTags: ["Merchants"],
    }),

    /* ════════════  MERCHANT (self) ══════════════ */
    /** Карточка текущего мерчанта */
    getMyMerchant: builder.query({
      query: () => "v1/merchants/me/",
      providesTags: ["Merchants"],
    }),

    updateMyMerchant: builder.mutation({
      query: (patch) => ({
        url: "v1/merchants/me/",
        method: "PATCH",
        body: patch,
      }),
      invalidatesTags: ["Merchants"],
    }),

    /** Все платежи данного мерчанта */
    getMyPayments: builder.query({
      query: (params) => ({
        url: "v1/payments/me/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["MyPayments"],
    }),

    getMyTestPaymentMethods: builder.query({
      query: () => "v1/merchant/test-payment/methods/",
      providesTags: ["Methods"],
    }),

    createMyTestPayment: builder.mutation({
      query: (body) => ({
        url: "v1/merchant/test-payment/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["MyPayments"],
    }),

    /* ════════════  WITHDRAWALS  ═════════════════ */
    /** Список заявок на вывод */
    getWithdrawals: builder.query({
      query: (params) => ({
        url: "v1/merchant/withdraw/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["Withdrawals"],
    }),

    /** Создать заявку на вывод */
    createWithdrawal: builder.mutation({
      query: (body) => ({
        url: "v1/merchant/withdraw/",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Withdrawals"],
    }),

    /* ════════════  METHODS  ═════════════════════ */
    getMethods: builder.query({
      query: (params) => ({
        url: "v1/methods/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: ["Methods"],
    }),

    getMethodTypes: builder.query({
      query: () => 'v1/method-types/', // Эндпоинт для получения MethodType (slug, name)
      providesTags: ["MethodTypes"],
    }),

    createMethodType: builder.mutation({
      query: (body) => ({ url: "v1/admin/method-types/", method: "POST", body }),
      invalidatesTags: ["MethodTypes"],
    }),

    updateMethodType: builder.mutation({
      query: ({ currentSlug, ...patch }) => ({
        url: `v1/admin/method-types/${currentSlug}/`,
        method: "PATCH",
        body: patch,
      }),
      invalidatesTags: ["MethodTypes", "Methods"],
    }),

    createMethod: builder.mutation({
      query: (body) => ({ url: "v1/methods/", method: "POST", body }),
      invalidatesTags: ["Methods"],
    }),

    updateMethod: builder.mutation({
      query: ({ id, ...patch }) => ({
        url: `v1/methods/${id}/`,
        method: "PATCH",
        body: patch,
      }),
      invalidatesTags: ["Methods"],
    }),

    deleteMethod: builder.mutation({
      query: (id) => ({ url: `v1/methods/${id}/`, method: "DELETE" }),
      invalidatesTags: ["Methods"],
    }),

    /* ════════════  API-TOKENS  ══════════════════ */
    getMerchantTokens: builder.query({
      query: (id) => ({
        url: "v1/tokens/",
        params: withDefaultListPagination({ merchant: id }),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: (_r, _e, id) => [{ type: "Tokens", id, merchant:id }],
    }),

    createToken: builder.mutation({
      query: ({ merchantId, ...body }) => ({
        url: "v1/tokens/create/",
        method: "POST",
        body: { ...body, merchant: merchantId },
      }),
      invalidatesTags: (_r, _e, { merchantId }) => [
        { type: "Tokens", id: merchantId },
      ],
    }),
  }),
});

/* ── экспорт хуков ─────────────────────────────────────────── */
export const {
  /* admin-panel merchants */
  useGetMerchantsQuery,
  useCreateMerchantMutation,
  useUpdateMerchantMutation,
  useDeleteMerchantMutation,
  useToggleMerchantMutation,

  /* methods */
  useGetMethodsQuery,
  useCreateMethodMutation,
  useUpdateMethodMutation,
  useDeleteMethodMutation,

  /* API-tokens */
  useGetMerchantTokensQuery,
  useCreateTokenMutation,

  /* self */
  useGetMyMerchantQuery,
  useUpdateMyMerchantMutation,
  useGetMyPaymentsQuery,
  useGetMyTestPaymentMethodsQuery,
  useCreateMyTestPaymentMutation,

useGetMethodTypesQuery,
useCreateMethodTypeMutation,
useUpdateMethodTypeMutation,
  /* withdrawals */
  useGetWithdrawalsQuery,
  useCreateWithdrawalMutation,
} = merchantsApi;
