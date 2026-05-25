import { createSlice } from '@reduxjs/toolkit';
import { authApi } from '../../api/auth';

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    access: null,
    refresh: null,
    user: null,
  },
  reducers: {
    logout: (state) => {
      state.access = null;
      state.refresh = null;
      state.user = null;
      localStorage.removeItem('accessToken')
      localStorage.removeItem('refreshToken')
    },
    setCredentials:(state,action)=>{
      state.access = action.payload
    }
  },
  extraReducers: (builder) => {
    builder.addMatcher(
      authApi.endpoints.login.matchFulfilled,
      (state, { payload }) => {
        state.access = payload.access;
        state.refresh = payload.refresh;
      }
    );
    builder.addMatcher(
      authApi.endpoints.getMe.matchFulfilled,
      (state, { payload }) => {
        state.user = payload;
      }
    );
  },
});

export const { logout,setCredentials } = authSlice.actions;
export default authSlice.reducer;
