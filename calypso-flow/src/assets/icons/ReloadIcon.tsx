import React from "react";

interface ReloadIconProps {
  className?: string;
  color?: string;
  hoverColor?: string;
  clickColor?: string;
  style?: React.CSSProperties;
}

const ReloadIcon: React.FC<ReloadIconProps> = ({
  className = "w-5 h-5 transition-all",
  color = "rgba(128, 128, 128, 0.55)",
  hoverColor = "#0A66EB",
  clickColor = "#1B59BE",
  style,
}) => {
  return (
    <svg
      width="21"
      height="21"
      viewBox="0 0 21 21"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} reload-icon`}
      style={
        {
          transition: "all 0.15s ease-in-out",
          "--normal-color": color,
          "--hover-color": hoverColor,
          "--click-color": clickColor,
          ...style,
        } as React.CSSProperties & { [key: string]: string }
      }
    >
      <defs>
        <style>{`
          .reload-icon path {
            fill: var(--normal-color);
            transition: fill 0.15s ease-in-out, transform 0.15s ease-in-out;
          }
          .reload-icon:hover path {
            fill: var(--hover-color) !important;
          }
          .reload-icon:active path {
            fill: var(--click-color) !important;
          }
        `}</style>
      </defs>
      <path d="M19.2411 10.49C18.6074 10.4956 18.075 10.9655 17.9935 11.5911C17.3897 15.6973 13.5566 18.5388 9.43181 17.9378C5.30706 17.3368 2.45268 13.5209 3.05638 9.41475C3.66009 5.30858 7.49328 2.46706 11.618 3.06805C13.024 3.2729 14.3434 3.86868 15.4244 4.7869L14.4775 5.72951C14.1503 6.0553 14.1504 6.58348 14.4776 6.90919C14.6353 7.06614 14.8494 7.15404 15.0724 7.15341H18.9152C19.3779 7.15341 19.7531 6.77996 19.7531 6.31927V2.49381C19.753 2.03312 19.3777 1.65974 18.915 1.65982C18.6928 1.65986 18.4798 1.74772 18.3227 1.90405L17.2066 3.01514C13.0542 -0.647225 6.70551 -0.265129 3.02653 3.86864C-0.652455 8.00242 -0.26855 14.3225 3.88389 17.9849C8.03634 21.6473 14.385 21.2651 18.064 17.1314C19.359 15.6762 20.1999 13.8767 20.4838 11.9532C20.5948 11.2645 20.1241 10.6166 19.4323 10.506C19.3691 10.4959 19.3052 10.4905 19.2411 10.49Z" />
    </svg>
  );
};

export default ReloadIcon;
