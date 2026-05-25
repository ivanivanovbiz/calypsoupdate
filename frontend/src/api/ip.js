// src/api/ipApi.js
import { baseApi } from './'; // Убедитесь, что baseApi правильно импортирован
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const ipApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getAllowedIps: builder.query({
      query: (userId) => ({
        url: `v1/users/ip/${userId}`,
        params: withDefaultListPagination(),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: (result, error, userId) => [{ type: 'AllowedIp', id: userId }],
    }),

    // 2. POST: Добавление нового разрешенного IP-адреса
    // Эндпоинт: POST /v1/users/ip/
    addAllowedIp: builder.mutation({
      query: (ipData) => ({
        url: 'v1/users/ip/', // Для создания, как правило, URL без ID
        method: 'POST',
        body: ipData, // ipData должен содержать { user: <user_id>, ip_adress: <string> }
      }),
      invalidatesTags: (result, error, ipData) => [{ type: 'AllowedIp', id: ipData.user }],
    }),

    // --- 3. НОВАЯ МУТАЦИЯ: ОБНОВЛЕНИЕ СУЩЕСТВУЮЩЕГО IP-АДРЕСА ---
    // Эндпоинт: PUT/PATCH /v1/users/ip/{id}/
    // Принимает: { id: <ip_id>, user: <user_id>, ip_adress: <new_ip_string> }
    updateAllowedIp: builder.mutation({
      query: ({ id, ip_adress }) => {
        console.log(id,ip_adress,'as');
        
        return { // Принимаем id IP-адреса и остальные данные для обновления
        url: `v1/users/ip/${id}/`, // URL для конкретного IP по его ID
        method: 'PUT', // Используем PUT для полной замены данных объекта. Можно использовать 'PATCH' для частичного обновления.
        body: {
            ip_adress
        }, // `patch` будет содержать { user: <user_id>, ip_adress: <new_ip_string> }
      }
      },
      // После успешного обновления IP, инвалидируем кэш для конкретного пользователя
      // Предполагается, что `patch.user` содержит ID пользователя
      invalidatesTags: (result, error, patch) => [{ type: 'AllowedIp', id: patch.user }],
    }),

    // 4. DELETE: Удаление разрешенного IP-адреса по ID
    // Эндпоинт: DELETE /v1/users/ip/{id}/
    deleteAllowedIp: builder.mutation({
      query: ({ id }) => ({
        url: `v1/users/ip/${id}/`, // URL для конкретного IP по его ID
        method: 'DELETE',
      }),
      invalidatesTags: (result, error, { userId }) => [{ type: 'AllowedIp', id: userId }],
    }),

    // ... другие эндпоинты
  }),
});

// Экспортируем все хуки, включая новую мутацию
export const {
  useGetAllowedIpsQuery,
  useAddAllowedIpMutation,
  useUpdateAllowedIpMutation, // <--- Добавлено
  useDeleteAllowedIpMutation,
} = ipApi;
