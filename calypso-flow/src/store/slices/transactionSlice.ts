import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { OrderData } from '../../types';
import { apiService } from '../../services/api';

interface TransactionState {
  orderData: OrderData | null;
  status: 'idle' | 'loading' | 'succeeded' | 'failed';
  error: string | null;
  pollingInterval: number | null;
  isPolling?: boolean;
}

const initialState: TransactionState = {
  orderData: null,
  status: 'idle',
  error: null,
  pollingInterval: null,
  isPolling: false,
};

export const fetchTransaction = createAsyncThunk(
  'transaction/fetchTransaction',
  async (orderId: string) => {
    const response = await apiService.fetchTransaction(orderId);
    return response.data;
  }
);

export const updateTransactionStatus = createAsyncThunk(
  'transaction/updateStatus',
  async ({ orderId, status }: { orderId: string; status: string }) => {
    const response = await apiService.updateTransactionStatus(orderId, status);
    return response;
  }
);

const transactionSlice = createSlice({
  name: 'transaction',
  initialState,
  reducers: {
    setOrderData: (state, action: PayloadAction<OrderData>) => {
      state.orderData = action.payload;
      state.status = 'succeeded';
      state.error = null;
    },
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.status = action.payload ? 'loading' : 'idle';
    },
    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
      state.status = 'failed';
    },
    clearError: (state) => {
      state.error = null;
    },
    setPollingInterval: (state, action: PayloadAction<number | null>) => {
      state.pollingInterval = action.payload;
    },
    setIsPolling: (state, action: PayloadAction<boolean>) => {
      state.isPolling = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransaction.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(fetchTransaction.fulfilled, (state, action) => {
        const payload = action.payload;
        if (!payload) {
          state.orderData = null;
        } else {
          // После «Подтвердить перевод» / «Отменить сделку» / истечения времени мок/бэк может вернуть старый state; не затираем checking / in_check / canceled / expired.
          const current = state.orderData?.state;
          const preservedState =
            (current === 'checking' && payload.state === 'pending') ||
            (current === 'in_check' && payload.state === 'pending') ||
            (current === 'canceled' && payload.state !== 'canceled') ||
            (current === 'expired' && payload.state !== 'expired')
              ? current
              : payload.state;
          state.orderData = { ...payload, state: preservedState };
        }
        state.status = 'succeeded';
        state.error = null;
      })
      .addCase(fetchTransaction.rejected, (state, action) => {
        state.status = 'failed';
        state.error = action.error.message || 'Failed to fetch transaction';
      })
      .addCase(updateTransactionStatus.fulfilled, (state, action) => {
        // Transaction status updated successfully — создаём новый объект, чтобы UI сразу показал экран статуса (checking / canceled и т.д.)
        const requestedStatus = (action.meta.arg as { status?: string })?.status;
        const nextState = action.payload?.data?.state ?? requestedStatus ?? 'checking';
        if (state.orderData) {
          state.orderData = { ...state.orderData, state: nextState };
        }
      })
      .addCase(updateTransactionStatus.rejected, (state, action) => {
        state.error = action.error.message || 'Failed to update status';
      });
  },
});

export const {
  setOrderData,
  setLoading,
  setError,
  clearError,
  setPollingInterval,
  setIsPolling,
} = transactionSlice.actions;

export default transactionSlice.reducer; 
