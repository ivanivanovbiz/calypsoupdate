import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { uploadFile, setFileUploaded, setUploadError } from '../store/slices/uploadSlice';

export const useUpload = () => {
  const dispatch = useAppDispatch();
  const { orderId } = useParams<{ orderId: string }>();
  const { fileUploaded, uploadError, isUploading, uploadedFile } = useAppSelector((state) => state.upload);

  const handleFileUpload = useCallback(async (file: File) => {
    if (!orderId) return;

    try {
      await dispatch(uploadFile({ orderId, file })).unwrap();
      dispatch(setFileUploaded(true));
    } catch (error) {
      dispatch(setUploadError(error instanceof Error ? error.message : 'Upload failed'));
    }
  }, [dispatch, orderId]);

  const clearUploadError = useCallback(() => {
    dispatch(setUploadError(null));
  }, [dispatch]);

  const resetUpload = useCallback(() => {
    dispatch(setFileUploaded(false));
    dispatch(setUploadError(null));
  }, [dispatch]);

  return {
    fileUploaded,
    uploadError,
    isUploading,
    uploadedFile,
    handleFileUpload,
    clearUploadError,
    resetUpload,
  };
}; 