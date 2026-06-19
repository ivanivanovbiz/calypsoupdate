import { configureStore } from '@reduxjs/toolkit';
import transactionReducer from './slices/transactionSlice';
import uploadReducer from './slices/uploadSlice';
import uiReducer from './slices/uiSlice';

export const store = configureStore({
  reducer: {
    transaction: transactionReducer,
    upload: uploadReducer,
    ui: uiReducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        ignoredActions: ['transaction/setOrderData'],
        ignoredPaths: ['transaction.orderData'],
      },
    }),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch; 