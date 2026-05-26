import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setCancelPopupOpen,
  setIsCancelling,
  setShowSupport,
  setLogoMissing,
  resetUI,
} from '../store/slices/uiSlice';

export const useUI = () => {
  const dispatch = useAppDispatch();
  const { isCancelPopupOpen, isCancelling, showSupport, logoMissing } = useAppSelector(
    (state) => state.ui
  );

  const openCancelPopup = useCallback(() => {
    dispatch(setCancelPopupOpen(true));
  }, [dispatch]);

  const closeCancelPopup = useCallback(() => {
    dispatch(setCancelPopupOpen(false));
  }, [dispatch]);

  const setCancelling = useCallback((cancelling: boolean) => {
    dispatch(setIsCancelling(cancelling));
  }, [dispatch]);

  const showSupportSection = useCallback(() => {
    dispatch(setShowSupport(true));
  }, [dispatch]);

  const hideSupportSection = useCallback(() => {
    dispatch(setShowSupport(false));
  }, [dispatch]);

  const setLogoError = useCallback((missing: boolean) => {
    dispatch(setLogoMissing(missing));
  }, [dispatch]);

  const resetUIState = useCallback(() => {
    dispatch(resetUI());
  }, [dispatch]);

  return {
    isCancelPopupOpen,
    isCancelling,
    showSupport,
    logoMissing,
    openCancelPopup,
    closeCancelPopup,
    setCancelling,
    showSupportSection,
    hideSupportSection,
    setLogoError,
    resetUIState,
  };
}; 