import { baseApi } from './';
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const walletApi = baseApi.injectEndpoints({
  // Определяем теги для инвалидации кэша.
  // Это позволит RTK Query автоматически обновлять данные после мутации.
  tagTypes: ['UsdtTransactions'], 
  endpoints: (builder) => ({
    getUsdtTransactionRequests: builder.query({
      query: (params) => ({
        url: 'v1/wallet/transactions/',
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      // При получении данных, они "помечаются" этим тегом.
      providesTags: ['UsdtTransactions'], 
    }),
    // Добавляем новую мутацию для обновления транзакции
    updateUsdtTransactionRequest: builder.mutation({
      query: ({ id, ...patch }) => ({
        url: `v1/wallet/transactions/${id}/`, // Убедитесь, что URL правильный
        method: 'PATCH', // Используем PATCH для частичного обновления
        body: patch, // Отправляем только те поля, которые хотим изменить (например, { status: 'completed' })
      }),
      // После успешной мутации, кэш с тегом 'UsdtTransactions' будет инвалидирован,
      // и getUsdtTransactionRequests автоматически выполнится снова, чтобы обновить данные.
      invalidatesTags: ['UsdtTransactions'], 
    }),
  }),
});

export const {
  useGetUsdtTransactionRequestsQuery,
  useUpdateUsdtTransactionRequestMutation, 
} = walletApi;
