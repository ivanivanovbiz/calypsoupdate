require("dotenv").config();

const style = process.env.VITE_STYLE || "default";

// Theme configurations per brand.
// To add a new brand, create a new key here and add logos to src/assets/brand/<name>/
// See BRANDING.md for detailed instructions.
const stylesConfig = {
  default: {
    colors: {
      base: {
        light: "#FFFFFF",
        dark: "#161616",
      },
      gray: {
        light: "#323232",
        dark: "#F5F5F5",
      },
      gray2: {
        light: "#6A6A70",
        dark: "#8D8D93",
      },
      gray3: {
        light: "#A2A2A7",
        dark: "#393939",
      },
      tintedGray: "rgba(128, 128, 128, 0.55)",
      tintedGray2: "rgba(120, 120, 128, 0.2)",
      tintedGray3: "rgba(120, 120, 128, 0.12)",

      accent: {
        DEFAULT: "#007AFF",
        hover: "#0A66EB",
        active: "#1B59BE",
        darkDefault: "#0A84FF",
        darkHover: "#0070EB",
        darkActive: "#0A84FF",

        tinted: {
          DEFAULT: "rgba(0, 122, 255, 0.15)",
          hover: "rgba(10, 102, 235, 0.25)",
          active: "rgba(27, 89, 190, 0.45)",
        },
      },
      red: {
        DEFAULT: "#FF3B30",
        hover: "#EB271C",
        active: "#D02D24",
        darkDefault: "#FF443A",
        darkHover: "#EB3026",
        darkActive: "#0A84FF",
        tinted: {
          DEFAULT: "rgba(255, 59, 48, 0.15)",
          hover: "rgba(235, 39, 28, 0.25)",
          active: "rgba(208, 45, 36, 0.45)",
        },
      },
      green: "#34C759",

      lightMainBackground: "#F2F2F7",
      darkMainBackground: "#000000",
      lightBackground: "#FFFFFF",
      lightBackgroundBlocks: "#F7F7F8",
      darkBackground: "#181A20",
      darkBackgroundBlocks: "#0E1015",
      darkBorder: "#222226",
      lightText: "#232323",
      darkText: "#FFFFFF",
      defaultBlue: "#1D1ADA",
      defaultActiveBlue: "#003AD3",
      greyTextColor: "#B5B5B5",
      grayDefault: "#6A6A70",
      grayDefaultSec: "#8D8D93",
      whiteDefault: "#E2E2EE",
      whiteMain: "#F2F2F7",
      disabled: "#787880",
      disabledText: "#808080",
      white: "#ffffff",

      stroke: "#E2E2EE",
      logo: {
        light: "#333333",
        dark: "#1FFFFF",
      },
      pageBackground: {
        light: "#F2F7F7",
        dark: "#000000",
      },
    },
    spacing: {
      large: "32px",
      medium: "24px",
      primary: "16px",
      secondary: "12px",
      tertiary: "8px",
      main: "6px",
      quaternary: "4px",
    },
    borderRadius: {
      button: "14px",
      field: "10px",
      main: "8px",
    },
  },

  // Add new brand themes here. Example:
  // mybrand: {
  //   colors: { ...copy from default and override what you need... },
  //   spacing: { ...same as default or custom... },
  //   borderRadius: { ...same as default or custom... },
  // },
};

module.exports = {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Manrope",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      colors: {
        ...stylesConfig[style].colors,
      },
      spacing: {
        ...stylesConfig[style].spacing,
      },
      borderRadius: {
        ...stylesConfig[style].borderRadius,
      },
    },
  },
  plugins: [],
};
