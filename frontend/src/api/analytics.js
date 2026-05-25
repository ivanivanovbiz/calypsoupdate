// src/api/analyticsApi.js
import { baseApi } from "./";

export const analyticsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** ===== ADMIN ===== */
    getRevenueSeries: builder.query({
      query: ({ from, to, bucket = "day" }) => ({
        url: `v1/analytics/admin/revenue/series/?date_from=${from}&date_to=${to}&bucket=${bucket}`,
        method: "GET",
      }),
    }),
    getEmployeesIncome: builder.query({
      query: ({ from, to, limit = 50 }) => ({
        url: `v1/analytics/admin/employees/income/?date_from=${from}&date_to=${to}&limit=${limit}`,
        method: "GET",
      }),
    }),
    getApplicationsByStatus: builder.query({
      query: ({ from, to }) => ({
        url: `v1/analytics/admin/applications/statuses/?date_from=${from}&date_to=${to}`,
        method: "GET",
      }),
    }),
    getAppealsByStatus: builder.query({
      query: ({ from, to }) => ({
        url: `v1/analytics/admin/appeals/statuses/?date_from=${from}&date_to=${to}`,
        method: "GET",
      }),
    }),
    getDashboardSummary: builder.query({
      query: ({ from, to }) => ({
        url: `v1/analytics/admin/dashboard/?date_from=${from}&date_to=${to}`,
        method: "GET",
      }),
    }),

    /** ===== EMPLOYEE (СОТРУДНИК) ===== */
    getEmployeeSummary: builder.query({
      // args: { from, to, userId? }
      query: ({ from, to, userId }) => {
        const id = userId ? `&user_id=${userId}` : "";
        return {
          url: `v1/analytics/employee/summary?date_from=${from}&date_to=${to}${id}`,
          method: "GET",
        };
      },
    }),

    getEmployeeIncomeSeries: builder.query({
      // args: { from, to, bucket='day'|'week'|'month', userId? }
      query: ({ from, to, bucket = "day", userId }) => {
        const id = userId ? `&user_id=${userId}` : "";
        return {
          url: `v1/analytics/employee/income/series?date_from=${from}&date_to=${to}&bucket=${bucket}${id}`,
          method: "GET",
        };
      },
    }),

    getEmployeeRequestsStats: builder.query({
      // args: { from, to, userId? }
      query: ({ from, to, userId }) => {
        const id = userId ? `&user_id=${userId}` : "";
        return {
          url: `v1/analytics/employee/requests/stats?date_from=${from}&date_to=${to}${id}`,
          method: "GET",
        };
      },
    }),
  }),
  overrideExisting: false,
});

export const {
  // ADMIN
  useGetRevenueSeriesQuery,
  useGetEmployeesIncomeQuery,
  useGetApplicationsByStatusQuery,
  useGetAppealsByStatusQuery,
  useGetDashboardSummaryQuery,

  // EMPLOYEE
  useGetEmployeeSummaryQuery,
  useGetEmployeeIncomeSeriesQuery,
  useGetEmployeeRequestsStatsQuery,
} = analyticsApi;
