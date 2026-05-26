import "./App.css";
import { useRef, useState } from "react";
import { ThemeProvider } from "./providers/ThemeProvider";
import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import CreateTransaction from "./components/CreateTransaction/CreateTransaction.tsx";
import CardTransfer from "./components/payment/CardTransfer";
import PaymentView, { type PaymentViewState } from "./components/payment/PaymentView";
import AppHeader from "./components/AppHeader/AppHeader.tsx";
import OrderPageWrapper from "./components/OrderPageWrapper";
import { Provider } from "react-redux";
import { store } from "./store";

const showLogo = import.meta.env.VITE_SHOW_LOGO;

const CardTransferPage = () => (
  <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
    {showLogo === "show" && (
      <header className="flex-shrink-0 w-full">
        <AppHeader />
      </header>
    )}
    <main className="flex-1 flex flex-col items-center w-full min-h-0">
      <CardTransfer />
    </main>
  </div>
);

const SbpC2cMockPage = () => {
  const [mockState, setMockState] = useState<PaymentViewState>("active");

  const handleConfirmPaid = () => {
    setMockState("pending");
  };

  const handleCancelConfirm = () => {
    setMockState("canceled");
  };

  return (
    <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
      {showLogo === "show" && (
        <header className="flex-shrink-0 w-full">
          <AppHeader />
        </header>
      )}
      <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0 px-4">
        <PaymentView
          state={mockState}
          title="Оплата"
          subtitle="Перевод по СБП"
          amount="12 450"
          currency="₽"
          paymentMethod="СБП"
          qrValue="https://example.com/sbp?amount=12450"
          expiresInSeconds={900}
          infoRows={[
            { label: "Реквизит", value: "+7 900 123-45-67", copyable: true, emphasis: true },
            { label: "Банк", value: "Тест Банк", emphasis: true },
            { label: "Получатель", value: "Иванов Иван", emphasis: true },
            { label: "Сумма", value: "12 450 ₽", accent: true },
          ]}
          instructions={[
            "Откройте приложение вашего банка",
            "Перейдите в раздел «Перевод по СБП»",
            "Введите номер телефона получателя",
            "Подтвердите перевод",
          ]}
          warning="Переводите только указанную сумму, иначе платёж может не зачислиться."
          accentTheme="green"
          showMethodBadge={false}
          onConfirmPaid={handleConfirmPaid}
          onCancelConfirm={handleCancelConfirm}
          onReturn={() => setMockState("active")}
        />
      </main>
    </div>
  );
};

const CardC2cMockPage = () => {
  const [mockState, setMockState] = useState<PaymentViewState>("active");
  const pendingTimeoutRef = useRef<number | null>(null);

  const handleConfirmPaid = () => {
    setMockState("pending");
  };

  const handleCancelConfirm = () => {
    if (pendingTimeoutRef.current) {
      window.clearTimeout(pendingTimeoutRef.current);
    }
    setMockState("canceled");
  };

  return (
    <div className="flex flex-col min-h-dvh min-h-screen flex-1 bg-lightMainBackground dark:bg-darkMainBackground pb-6">
      {showLogo === "show" && (
        <header className="flex-shrink-0 w-full">
          <AppHeader />
        </header>
      )}
      <main className="flex-1 flex flex-col items-center justify-center w-full min-h-0 px-4">
        <PaymentView
          state={mockState}
          title="Оплата"
          subtitle="Перевод по карте"
          amount="12 450"
          currency="₽"
          paymentMethod="Перевод по номеру карты"
          expiresInSeconds={900}
          infoRows={[
            { label: "Номер карты", value: "5536 9134 1234 5678", copyable: true, emphasis: true },
            { label: "Банк", value: "Тест Банк", emphasis: true },
            { label: "Получатель", value: "Иванов Иван", emphasis: true },
            { label: "Сумма", value: "12 450 ₽", accent: true },
          ]}
          instructions={[
            "Откройте приложение вашего банка",
            "Перейдите в раздел «Перевод по карте»",
            "Введите номер карты получателя",
            "Укажите сумму и подтвердите перевод",
          ]}
          warning="Переводите только указанную сумму, иначе платёж может не зачислиться."
          accentTheme="green"
          showQr={false}
          showInstructions
          showMethodBadge={false}
          onConfirmPaid={handleConfirmPaid}
          onCancelConfirm={handleCancelConfirm}
          onReturn={() => setMockState("active")}
        />
      </main>
    </div>
  );
};

//https://pp-agregator.gost-fintech.com/api/v2/orders/pde6104b2-2a72-43eb-9fd1-28dbfaacc3d6r
// p27d23903-3be1-460a-b0d5-94fe330b6b4er


function App() {
  return (
    <div className="flex flex-col min-h-dvh min-h-screen w-full">
      <div className="flex flex-col flex-1 min-h-0">
    <Provider store={store}>
      <ThemeProvider>
        <Router>
          <div className="flex flex-col flex-1 min-h-0">
          <Routes>
            {/* страница оплаты по карте (новый дизайн) */}
            <Route path="/mock-tbank" element={<CardTransferPage />} />
            {/* страница оплаты СБП (mock) */}
            <Route path="/mock-sbp" element={<SbpC2cMockPage />} />
            {/* страница оплаты C2C (mock) */}
            <Route path="/mock-c2c" element={<CardC2cMockPage />} />
            <Route path="/:orderId" element={<OrderPageWrapper />} />
            <Route
              path="/"
              element={
                <div className="app h-screen">
                  <div className="main__block bg-lightMainBackground dark:bg-darkMainBackground">
                    <div className="bg-no-repeat bg-cover bg-[65px_30px] py-[43px] min-h-screen h-auto">
                      <CreateTransaction />
                    </div>
                  </div>
                </div>
              }
            />
          </Routes>
          </div>
        </Router>
      </ThemeProvider>
    </Provider>
      </div>
    </div>
  );
}

export default App;
