// src/api/authApi.js (или ваш общий API-файл)
import { baseApi } from './'; // Убедитесь, что путь к baseApi верный
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // GET-запрос для получения списка логов аутентификации
    getAuthLogs: builder.query({
      query: (params) => ({
        url: 'v1/users/auth/logs/',
        params: withDefaultListPagination(params),
      }), // URL без параметров
      transformResponse: unwrapPaginatedResults,
      // Добавляем теги, если эти данные могут быть инвалидированы
      // Например, если есть мутация для очистки логов или привязки к конкретному пользователю
      // providesTags: ['AuthLog'],
    }),

    // Здесь могут быть другие эндпоинты, связанные с аутентификацией
    // login: builder.mutation({ ... }),
    // register: builder.mutation({ ... }),
  }),
});

// Экспортируем хук для использования в компонентах React
export const {
  useGetAuthLogsQuery,
} = authApi;
