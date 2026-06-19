
const CheckLanIcon = ({ darkTheme = false }) => (
    <svg width="10" height="8" viewBox="0 0 10 8" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
            fillRule="evenodd"
            clipRule="evenodd"
            d="M9.70711 1.29289C10.0976 1.68342 10.0976 2.31658 9.70711 2.70711L4.70711 7.70711C4.31658 8.09763 3.68342 8.09763 3.29289 7.70711L0.292893 4.70711C-0.0976311 4.31658 -0.0976311 3.68342 0.292893 3.29289C0.683417 2.90237 1.31658 2.90237 1.70711 3.29289L4 5.58579L8.29289 1.29289C8.68342 0.902369 9.31658 0.902369 9.70711 1.29289Z"
            fill={darkTheme ? "#808080" : "#404040"} // Темный серый для dark, светлый серый для light
            fillOpacity={darkTheme ? "0.8" : "1"}
        />
    </svg>
);

export default CheckLanIcon;