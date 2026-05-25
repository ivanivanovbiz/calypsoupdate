// src/api/payment.js
import { baseApi } from "@/api"; // Убедитесь, что путь верен
import { withDefaultListPagination } from "./pagination";

export const paymentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Получение всех заявок на оплату
    getPaymentRequests: builder.query({
      query: (params) => ({
        url: "v1/confirm-payment/",
        params: withDefaultListPagination(params),
      }),
      // Тег, который будет инвалидироваться после мутаций
      providesTags: ["PaymentRequest"],
    }),

    // Подтверждение заявки
    confirmPaymentRequest: builder.mutation({
      query: (arg) => {
        const id = typeof arg === 'object' ? arg.id : arg;
        const params = typeof arg === 'object' && arg.force_expired ? { force_expired: true } : undefined;
        return {
          url: `v1/confirm-payment/${id}/`,
          method: "POST",
          params,
        };
      },
      // Инвалидируем кеш после успешного подтверждения, чтобы данные обновились
      invalidatesTags: ["PaymentRequest"],
    }),

    // Отклонение заявки (это потребует нового эндпоинта на бэкенде)
    // Предположим, что на бэкенде будет что-то вроде /v1/reject-payment/{id}/
    rejectPaymentRequest: builder.mutation({
      query: (id) => ({
        url: `v1/reject-payment/${id}/`, // ЭТОТ ЭНДПОИНТ НУЖНО БУДЕТ СОЗДАТЬ НА БЭКЕНДЕ!
        method: "POST", // Или PUT, в зависимости от вашей логики
      }),
      invalidatesTags: ["PaymentRequest"],
    }),
  }),
});

export const {
  useGetPaymentRequestsQuery,
  useConfirmPaymentRequestMutation,
  useRejectPaymentRequestMutation, // Экспортируем новую мутацию
} = paymentApi;
