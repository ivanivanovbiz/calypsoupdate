import { useState, useCallback } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AppHeader from "../AppHeader/AppHeader";
import EnterCode from "./EnterCode";
import CancelPopup from "../CancelPopup/CancelPopup";
import { apiService } from "../../services/api";

const showLogo = import.meta.env.VITE_SHOW_LOGO;

const EnterCodePage = ({
  orderId,
  otp,
}: {
  orderId?: string;
  otp?: { time_send?: string | null; expired_sec?: number | string | null; resend_sec?: number | string | null } | null;
}) => {
  const navigate = useNavigate();
  const { orderId: routeOrderId } = useParams<{ orderId?: string }>();
  const effectiveOrderId = orderId ?? routeOrderId;
  const [isCancelPopupOpen, setIsCancelPopupOpen] = useState(false);

  const handleCancelClick = useCallback(() => {
    setIsCancelPopupOpen(true);
  }, []);

  const handleCancelPopupClose = useCallback(() => {
    setIsCancelPopupOpen(false);
  }, []);

  const handleCancelConfirm = useCallback(async () => {
    const id = effectiveOrderId;
    setIsCancelPopupOpen(false);

    if (!id) {
      navigate(-1);
      return;
    }

    try {
      await apiService.updateTransactionStatus(id, "canceled");
    } catch {
      // игнорируем ошибку отмены, просто показываем экран отмены
    } finally {
      navigate(`/${id}`);
    }
  }, [effectiveOrderId, navigate]);

  return (
    <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
      {showLogo === "show" && (
        <header className="flex-shrink-0 w-full">
          <AppHeader />
        </header>
      )}
      <main className="flex-1 flex flex-col items-center w-full min-h-0 py-6">
        <EnterCode orderId={effectiveOrderId} otp={otp} onCancelClick={handleCancelClick} />
      </main>
      <CancelPopup
        isOpen={isCancelPopupOpen}
        onClose={handleCancelPopupClose}
        onCancelConfirm={handleCancelConfirm}
      />
    </div>
  );
};

export default EnterCodePage;
