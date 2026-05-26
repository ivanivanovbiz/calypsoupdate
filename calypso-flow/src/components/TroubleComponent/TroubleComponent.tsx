// src/components/TroubleComponent/TroubleComponent.tsx
import React, { SVGProps, useEffect } from "react";
import Line from "../../ui/Line/Line";
import Block from "../../assets/icons/block.svg?react";
import Flag from "../../assets/icons/flag.svg?react";
import Question from "../../assets/icons/question.svg?react";
import CancelIcon from "../../assets/icons/cancelIcon.svg?react";
import InstructionsIcon from "../../assets/icons/InstructionsIcon.svg?react";
import Button from "../Button/Button";
import { useTranslation } from "react-i18next";

type TroubleItem = {
  id: string;
  icon: React.FunctionComponent<React.SVGProps<SVGSVGElement>> | string;
  title: string;
  description: string[];
  buttonText: string;
  buttonAction?: () => void;
  buttonVariant?:
  | "tertiaryBlue"
  | "tertiaryRed"
  | "secondaryRed"
  | "secondaryBlue"
  | "primaryBlue"
  | "primaryRed"
  | "disabled";
  buttonClassName?: string;
  fullWidth?: boolean;
  buttonIcon?: React.FunctionComponent<React.SVGProps<SVGSVGElement>> | string;
};

type TroubleComponentProps = {
  isOpen: boolean;
  openPopup: () => void;
  onCancelConfirm: () => void;
  onClose: () => void;
  loading: boolean;
  onContactSupport: () => void;
  showVideoInstruction?: boolean;
};

const TroubleComponent: React.FC<TroubleComponentProps> = ({
  openPopup,
  onContactSupport,
  showVideoInstruction = true,
}) => {
  const { t } = useTranslation();
  const [activeItem, setActiveItem] = React.useState<string | null>(null);
  const [showVideo, setShowVideo] = React.useState(false);

  const handleCancelPayment = () => {
    openPopup();
  };

  const handleShowInstructions = () => {
    setShowVideo(true);
  };

  const handleCloseVideo = () => {
    setShowVideo(false);
  };

  // Закрытие по Esc
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setShowVideo(false);
      }
    };
    if (showVideo) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showVideo]);

  const allTroubleItems: TroubleItem[] = [
    {
      id: "block",
      icon: Block,
      title: t("mainBlock.troubleComponent.bankBlockedTransfer"),
      description: [
        t("mainBlock.troubleComponent.bankBlockedTransferDesc1"),
        t("mainBlock.troubleComponent.bankBlockedTransferDesc2"),
      ],
      buttonText: t("mainBlock.troubleComponent.cancelPayment"),
      buttonAction: handleCancelPayment,
      buttonVariant: "secondaryRed",
      buttonClassName: "text-secondBlue",
      buttonIcon: CancelIcon,
    },
    {
      id: "amount",
      icon: Flag,
      title: t("mainBlock.troubleComponent.wrongAmount"),
      description: [
        t("mainBlock.troubleComponent.wrongAmountDesc1"),
        t("mainBlock.troubleComponent.wrongAmountDesc2"),
      ],
      buttonText: t("mainBlock.troubleComponent.contactSupport"),
      fullWidth: true,
      buttonAction: onContactSupport,
      buttonVariant: "secondaryRed",
      buttonClassName: "w-full text-secondBlue",
    },
    {
      id: "howto",
      icon: Question,
      title: t("mainBlock.troubleComponent.howToTransfer"),
      description: [t("mainBlock.troubleComponent.howToTransferDesc1")],
      buttonText: t("mainBlock.troubleComponent.viewInstructions"),
      buttonAction: handleShowInstructions,
      buttonIcon: InstructionsIcon,
    },
  ];

  // Фильтруем элементы в зависимости от showVideoInstruction
  const troubleItems = showVideoInstruction
    ? allTroubleItems
    : allTroubleItems.filter(item => item.id !== "howto");

  const toggleItem = (id: string) => {
    setActiveItem(activeItem === id ? null : id);
  };

  return (
    <>
      {/* Видео-инструкция: адаптивно */}
      {showVideo && (
        <>
          {/* Overlay для мобильных */}
          <div
            className="fixed inset-0 bg-black bg-opacity-95 z-50 flex items-center justify-center md:hidden"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseVideo();
            }}
          >
            <div className="absolute top-4 right-4 z-[100]">
              <button
                onClick={handleCloseVideo}
                className="text-white text-3xl bg-black bg-opacity-60 rounded-full w-10 h-10 flex items-center justify-center"
                aria-label="Закрыть видео"
              >
                ✕
              </button>
            </div>
            <video
              src="/video/psp-demo.mp4"
              controls
              autoPlay
              className="w-full h-full object-contain"
            />
          </div>
          {/* Desktop: видео справа с overlay на весь экран, без затемнения */}
          <div
            className="hidden md:flex fixed inset-0 z-50 flex-row items-center justify-end"
            onClick={(e) => {
              if (e.target === e.currentTarget) handleCloseVideo();
            }}
          >
            <div className="relative h-full w-1/4 flex flex-col items-center justify-center">
              <button
                onClick={handleCloseVideo}
                className="absolute top-4 right-4 z-[100] text-white text-3xl bg-black bg-opacity-60 rounded-full w-10 h-10 flex items-center justify-center"
                aria-label="Закрыть видео"
              >
                ✕
              </button>
              <video
                src="/video/psp-demo.mp4"
                controls
                autoPlay
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        </>
      )}

      <div className="md:max-w-[440px] w-full grid px-10 mt-12">
        <div className="text-[17px] mb-3 font-bold text-gray2-light dark:text-gray2-dark">
          {t("mainBlock.paymentTrouble")}
        </div>
        <Line />
        {troubleItems.map((item, index) => {
          const isActive = activeItem === item.id;
          const contentRef = React.useRef<HTMLDivElement>(null);
          const [maxHeight, setMaxHeight] = React.useState("0px");

          React.useEffect(() => {
            if (isActive && contentRef.current) {
              setMaxHeight(contentRef.current.scrollHeight + "px");
            } else {
              setMaxHeight("0px");
            }
          }, [isActive]);

          return (
            <div key={item.id}>
              <Button
                size="sm"
                variant="tertiaryBlue"
                className="flex !px-0  items-center gap-2 cursor-pointer py-primary text-secondBlue"
                onClick={() => toggleItem(item.id)}
              >
                <item.icon className="w-5 h-5  text-accent" />

                <div className="text-[13px] font-semibold text-left">
                  {item.title}
                </div>
              </Button>
              <div
                ref={contentRef}
                className="grid gap-3 accordion-content transition-all duration-500 overflow-hidden"
                style={{
                  maxHeight: maxHeight,
                  opacity: isActive ? 1 : 0,
                  transition:
                    "max-height 0.5s cubic-bezier(0.4,0,0.2,1), opacity 0.3s",
                }}
              >
                {item.description.map((text, idx) => (
                  <div
                    key={idx}
                    className="text-gray2-light dark:text-gray2-dark text-[13px] font-semibold"
                  >
                    {text}
                  </div>
                ))}
                <Button
                  NewIcon={item.buttonIcon as unknown as React.FunctionComponent<SVGProps<SVGSVGElement>>}
                  fullWidth={item.fullWidth}
                  variant={item.buttonVariant || "tertiaryBlue"}
                  size="lg"
                  className={`justify-start mb-3 ${item.buttonClassName || ""}`}
                  onClick={item.buttonAction}
                >
                  {item.buttonText}
                </Button>
              </div>
              {index !== troubleItems.length - 1 && <Line />}
            </div>
          );
        })}
      </div>
    </>
  );
};

export default TroubleComponent;
