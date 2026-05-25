// api/bank_details.js
import { baseApi } from './index';
import { withDefaultListPagination } from "./pagination";

export const bankDetailsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getBankDetails: builder.query({
      query: (params) => ({
        url: 'v1/users/bank_details/',
        params: withDefaultListPagination(params),
      }),
      providesTags: ['BankDetails'],
    }),
    getBankDetailById: builder.query({
      query: (id) => `v1/users/bank_details/${id}/`,
      providesTags: (result, error, id) => [{ type: 'BankDetails', id }],
    }),
    createBankDetail: builder.mutation({
      query: (data) => ({
        url: 'v1/users/bank_details/',
        method: 'POST',
        body: data,
      }),
      invalidatesTags: ['BankDetails'],
    }),
    updateBankDetail: builder.mutation({
      query: ({ id, ...patch }) => ({
        url: `v1/users/bank_details/${id}/`,
        method: 'PATCH',
        body: patch,
      }),
      invalidatesTags: (result, error, { id }) => [{ type: 'BankDetails', id }],
    }),
    deleteBankDetail: builder.mutation({
      query: (id) => ({
        url: `v1/users/bank_details/${id}/`,
        method: 'DELETE',
      }),
      invalidatesTags: ['BankDetails'],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetBankDetailsQuery,
  useGetBankDetailByIdQuery,
  useCreateBankDetailMutation,
  useUpdateBankDetailMutation,
  useDeleteBankDetailMutation,
} = bankDetailsApi;
