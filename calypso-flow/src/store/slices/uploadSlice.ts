import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { apiService } from '../../services/api';

interface UploadState {
  fileUploaded: boolean;
  uploadError: string | null;
  isUploading: boolean;
  uploadedFile: File | null;
}

const initialState: UploadState = {
  fileUploaded: false,
  uploadError: null,
  isUploading: false,
  uploadedFile: null,
};

export const uploadFile = createAsyncThunk(
  'upload/uploadFile',
  async ({ orderId, file }: { orderId: string; file: File }) => {
    const response = await apiService.uploadFile(orderId, file);
    return response;
  }
);

const uploadSlice = createSlice({
  name: 'upload',
  initialState,
  reducers: {
    setFileUploaded: (state, action: PayloadAction<boolean>) => {
      state.fileUploaded = action.payload;
    },
    setUploadError: (state, action: PayloadAction<string | null>) => {
      state.uploadError = action.payload;
    },
    setIsUploading: (state, action: PayloadAction<boolean>) => {
      state.isUploading = action.payload;
    },
    setUploadedFile: (state, action: PayloadAction<File | null>) => {
      state.uploadedFile = action.payload;
    },
    resetUploadState: (state) => {
      state.fileUploaded = false;
      state.uploadError = null;
      state.isUploading = false;
      state.uploadedFile = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(uploadFile.pending, (state) => {
        state.isUploading = true;
        state.uploadError = null;
      })
      .addCase(uploadFile.fulfilled, (state) => {
        state.isUploading = false;
        state.fileUploaded = true;
        state.uploadError = null;
      })
      .addCase(uploadFile.rejected, (state, action) => {
        state.isUploading = false;
        state.uploadError = action.error.message || 'Upload failed';
      });
  },
});

export const {
  setFileUploaded,
  setUploadError,
  setIsUploading,
  setUploadedFile,
  resetUploadState,
} = uploadSlice.actions;

export default uploadSlice.reducer; 