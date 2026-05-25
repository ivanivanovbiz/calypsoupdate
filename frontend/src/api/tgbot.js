import { baseApi } from "@/api";

export const tgBotApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBotToken: build.query({
      query: () => "v1/telegram/bot-token/",
      providesTags: ["TGBOT"],
    }),
    setBotToken: build.mutation({
      query: (token) => ({
        url: "v1/telegram/bot-token/",
        method: "PUT",
        body: { token },
      }),
      invalidatesTags: ["TGBOT"],
    }),
    clearBotToken: build.mutation({
      query: () => ({
        url: "v1/telegram/bot-token/",
        method: "DELETE",
      }),
      invalidatesTags: ["TGBOT"],
    }),
    getFinanceBotSettings: build.query({
      query: () => "v1/telegram/finance-bot/",
      providesTags: ["TGBOT"],
    }),
    setFinanceBotSettings: build.mutation({
      query: ({ token, chat_id }) => ({
        url: "v1/telegram/finance-bot/",
        method: "PUT",
        body: { token, chat_id },
      }),
      invalidatesTags: ["TGBOT"],
    }),
    clearFinanceBotSettings: build.mutation({
      query: () => ({
        url: "v1/telegram/finance-bot/",
        method: "DELETE",
      }),
      invalidatesTags: ["TGBOT"],
    }),
  }),
});

export const {
  useGetBotTokenQuery,
  useSetBotTokenMutation,
  useClearBotTokenMutation,
  useGetFinanceBotSettingsQuery,
  useSetFinanceBotSettingsMutation,
  useClearFinanceBotSettingsMutation,
} = tgBotApi;
