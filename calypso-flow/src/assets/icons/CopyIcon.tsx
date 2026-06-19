import React from "react";

interface CopyIconProps {
  className?: string;
  color?: string;
  hoverColor?: string;
  style?: React.CSSProperties;
}

const CopyIcon: React.FC<CopyIconProps> = ({
  className = "w-5 h-5 transition-all",
  color = "rgba(128, 128, 128, 0.55)",
  hoverColor = "#0A66EB",
  style,
}) => {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 22 22"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} copy-icon`}
      style={{
        transition: "all 0.15s ease-in-out",
        "--normal-color": color,
        "--hover-color": hoverColor,
        ...style,
      } as React.CSSProperties & { [key: string]: string }}
    >
      <defs>
        <style>{`
          .copy-icon path {
            stroke: var(--normal-color);
            transition: stroke 0.15s ease-in-out;
          }
          .copy-icon:hover path {
            stroke: var(--hover-color) !important;
          }
        `}</style>
      </defs>
      <path
        d="M8.56115 4.73176C8.56115 3.57258 8.56114 2.99298 8.75047 2.53578C9.00299 1.9262 9.48737 1.44188 10.0969 1.18937C10.5542 1 11.1337 1 12.2929 1H16.0247C18.3702 1 19.543 1 20.2717 1.72868C21.0004 2.45734 21.0004 3.63012 21.0004 5.97568V9.70744C21.0004 10.8667 21.0004 11.4462 20.811 11.9035C20.5585 12.513 20.0742 12.9974 19.4646 13.2499C19.0074 13.4392 18.4278 13.4392 17.2686 13.4392"
        strokeWidth="2"
      />
      <path
        d="M3.48784 8.56079H10.9514C12.3254 8.56079 13.4392 9.67464 13.4392 11.0486V18.5122C13.4392 19.8862 12.3254 21 10.9514 21H3.48784C2.11385 21 1 19.8862 1 18.5122V11.0486C1 9.67464 2.11385 8.56079 3.48784 8.56079Z"
        strokeWidth="2"
      />
    </svg>
  );
};

export default CopyIcon;
