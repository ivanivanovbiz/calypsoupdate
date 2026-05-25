// src/api/walletApi.js

import { baseApi } from './'; 

export const walletApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    
    createWithdrawal: builder.mutation({
      query: ({ user, amount, destination_address }) => ({
        
        url: 'v1/wallet/withdrawals/',
        method: 'POST',
        body: {
          user,
          amount,
          destination_address,
        },
      }),
    }),
  }),
  overrideExisting: false,
});

export const { useCreateWithdrawalMutation } = walletApi;