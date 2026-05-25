// src/api/users.ts
import { baseApi } from "@/api";
import { unwrapPaginatedResults, withDefaultListPagination } from "./pagination";

export const usersApi = baseApi.injectEndpoints({
  tagTypes: ["Users"],

  endpoints: (builder) => ({
    getUsers: builder.query({
      query: (params) => ({
        url: "v1/users/view/",
        params: withDefaultListPagination(params),
      }),
      transformResponse: unwrapPaginatedResults,
      providesTags: (result) =>
        result
          ? [
              ...result.map((u) => ({ type: "Users", id: u.id })),
              { type: "Users", id: "LIST" },
            ]
          : [{ type: "Users", id: "LIST" }],
    }),

    createUserAdmin: builder.mutation({
      query: ({ email, full_name, percent, role, allowed_method_type_ids = [] }) => {
        console.log("Registering user with data:", { email, full_name, percent, role, allowed_method_type_ids });
        return {
          url: "v1/users/register/",
          method: "POST",
          body: { email, full_name, percent: Number(percent), role, allowed_method_type_ids },
        };
      },
      invalidatesTags: [{ type: "Users", id: "LIST" }],
    }),

    editUser: builder.mutation({
      query: ({ id, ...rest }) => ({
        url: `v1/users/view/${id}/`,
        method: "PUT",
        body: rest,
      }),
      invalidatesTags: (arg) => [
        { type: "Users", id: arg.id },
        { type: "Users", id: "LIST" },
      ],
    }),
    getBalance: builder.mutation({
      query: () => ({ url: "v1/wallet/balance/" }),
    }),
regeneratePassword: builder.mutation({
  // принимает userId и отправляет { id: userId }
  query: (id) => ({
    url: "v1/users/generate_password/",
    method: "POST",
    body: { id },
  }),
}),
  }),
});

export const {
  useRegeneratePasswordMutation,
  useGetUsersQuery,
  useCreateUserAdminMutation,
  useEditUserMutation,
  useGetBalanceMutation,
} = usersApi;
