import React, { useState } from "react";
import { ExclamationCircleIcon } from "@heroicons/react/24/outline";
import CopyIcon from "../../assets/icons/CopyIcon.tsx";
import CheckIconSvg from "../../assets/icons/checkIcon.svg";

interface FormattedIdProps {
  id: string;
  visibleChars?: number;
}

const FormattedId: React.FC<FormattedIdProps> = ({ id, visibleChars = 3 }) => {
  const [copyStatus, setCopyStatus] = useState<{
    id: "idle" | "success" | "error" | "loading";
  }>({
    id: "idle",
  });

  const [fadeOut, setFadeOut] = useState<{
    id: boolean;
  }>({
    id: false,
  });

  const [showCopyIcon, setShowCopyIcon] = useState<{
    id: boolean;
  }>({
    id: true,
  });

  const copyToClipboard = (type: "id", text: string) => {
    setCopyStatus((prev) => ({ ...prev, [type]: "loading" }));
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopyStatus((prev) => ({ ...prev, [type]: "success" }));
        setTimeout(() => {
          setFadeOut((prev) => ({ ...prev, [type]: true }));
          setTimeout(() => {
            setCopyStatus((prev) => ({ ...prev, [type]: "idle" }));
            setFadeOut((prev) => ({ ...prev, [type]: false }));
            setShowCopyIcon((prev) => ({ ...prev, [type]: true }));
          }, 300);
        }, 1700);
      })
      .catch(() => {
        setCopyStatus((prev) => ({ ...prev, [type]: "error" }));
        setTimeout(
          () => setCopyStatus((prev) => ({ ...prev, [type]: "idle" })),
          2000,
        );
      });
  };

  if (!id || id.length < visibleChars + 6) {
    return (
      <div className="flex items-center gap-2">
        <div
          onClick={() => copyToClipboard("id", id)}
          className="cursor-pointer pr-1 w-fit h-5 relative group"
        >
          {copyStatus.id === "loading" ? (
            <ExclamationCircleIcon className="h-3 w-3 animate-spin" />
          ) : copyStatus.id === "success" ? (
            <img
              src={CheckIconSvg}
              alt="checkIcon"
              className="h-5 w-5"
              style={{
                animation: fadeOut.id
                  ? "fadeOut 0.3s ease-in forwards"
                  : "fadeIn 0.5s ease-out forwards",
              }}
            />
          ) : (
            <CopyIcon
              className="w-5 h-5 transition-all duration-150 ease-in-out"
              color="rgba(128, 128, 128, 0.55)"
              hoverColor="#0A66EB"
              style={{
                animation: showCopyIcon.id
                  ? "fadeIn 0.3s ease-out forwards"
                  : "none",
              }}
            />
          )}
        </div>
        <span
          onClick={() => copyToClipboard("id", id)}
          className="font-semibold cursor-pointer hover:opacity-80 transition-opacity"
          title={id}
        >
          {id}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <div
        onClick={() => copyToClipboard("id", id)}
        className="cursor-pointer pr-1 w-fit h-5 relative group"
      >
        {copyStatus.id === "loading" ? (
          <ExclamationCircleIcon className="h-3 w-3 animate-spin" />
        ) : copyStatus.id === "success" ? (
          <img
            src={CheckIconSvg}
            alt="checkIcon"
            className="h-5 w-5"
            style={{
              animation: fadeOut.id
                ? "fadeOut 0.3s ease-in forwards"
                : "fadeIn 0.5s ease-out forwards",
            }}
          />
        ) : (
          <CopyIcon
            className="w-5 h-5 transition-all duration-150 ease-in-out"
            color="rgba(128, 128, 128, 0.55)"
            hoverColor="#0A66EB"
            style={{
              animation: showCopyIcon.id
                ? "fadeIn 0.3s ease-out forwards"
                : "none",
            }}
          />
        )}
      </div>
      <span
        onClick={() => copyToClipboard("id", id)}
        className="font-semibold cursor-pointer hover:opacity-80 transition-opacity"
        title={id}
      >
        {id.slice(0, visibleChars)}...{id.slice(-6)}
      </span>

      <style
        dangerouslySetInnerHTML={{
          __html: `
          @keyframes fadeIn {
            0% {
              opacity: 0;
            }
            100% {
              opacity: 1;
            }
          }
          
          @keyframes fadeOut {
            0% {
              opacity: 1;
            }
            100% {
              opacity: 0;
            }
          }
        `,
        }}
      />
    </div>
  );
};

export default FormattedId;
