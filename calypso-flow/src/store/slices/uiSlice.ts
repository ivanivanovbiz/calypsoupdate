import { createSlice, PayloadAction } from '@reduxjs/toolkit';

interface UIState {
  isCancelPopupOpen: boolean;
  isCancelling: boolean;
  showSupport: boolean;
  logoMissing: boolean;
}

const initialState: UIState = {
  isCancelPopupOpen: false,
  isCancelling: false,
  showSupport: false,
  logoMissing: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setCancelPopupOpen: (state, action: PayloadAction<boolean>) => {
      state.isCancelPopupOpen = action.payload;
    },
    setIsCancelling: (state, action: PayloadAction<boolean>) => {
      state.isCancelling = action.payload;
    },
    setShowSupport: (state, action: PayloadAction<boolean>) => {
      state.showSupport = action.payload;
    },
    setLogoMissing: (state, action: PayloadAction<boolean>) => {
      state.logoMissing = action.payload;
    },
    resetUI: (state) => {
      state.isCancelPopupOpen = false;
      state.isCancelling = false;
      state.showSupport = false;
      state.logoMissing = false;
    },
  },
});

export const {
  setCancelPopupOpen,
  setIsCancelling,
  setShowSupport,
  setLogoMissing,
  resetUI,
} = uiSlice.actions;

export default uiSlice.reducer; 