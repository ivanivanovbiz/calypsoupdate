export const unwrapPaginatedResults = (response) => (
  Array.isArray(response) ? response : response?.results || []
);

export const DEFAULT_LIST_PAGE_SIZE = 1000;

export const withDefaultListPagination = (params = {}) => ({
  page: 1,
  page_size: DEFAULT_LIST_PAGE_SIZE,
  ...params,
});
