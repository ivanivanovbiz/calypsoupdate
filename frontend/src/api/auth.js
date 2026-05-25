// src/api/authApi.js
import { baseApi } from './';

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    login: builder.mutation({
      query: ({ email, password }) => {
        console.log(email,password);
        
        return {
        url: 'v1/users/token/',
        method: 'POST',
        body: { email, password },
      }
      },
    }),
    getMe: builder.query({
      query: () => 'v1/users/view/me/',
    }),
  }),
});

export const { useLoginMutation, useGetMeQuery, useLazyGetMeQuery } = authApi;
