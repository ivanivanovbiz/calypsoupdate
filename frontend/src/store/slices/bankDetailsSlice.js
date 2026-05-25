
import { createSlice } from '@reduxjs/toolkit';

const bankDetailsSlice = createSlice({
  name: 'bankDetails',
  initialState: {
    selectedBankId: null,
  },
  reducers: {
    setSelectedBankId: (state, action) => {
      state.selectedBankId = action.payload;
    },
  },
});

export const { setSelectedBankId } = bankDetailsSlice.actions;
export default bankDetailsSlice.reducer;
