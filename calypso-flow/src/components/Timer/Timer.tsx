import React, { useEffect, useState } from "react";
import timeIcon from "../../assets/icons/Timer.svg";
import moment from "moment-timezone";
import { useTranslation } from "react-i18next";

interface TimerProps {
  createdAt: string; // Вsремя, переданное через пропсы
}

const Timer: React.FC<TimerProps> = ({ createdAt }) => {
  const totalDuration = 900; // 15 минут в секундах
  const [timeLeft, setTimeLeft] = useState<number>(totalDuration);
  const { t } = useTranslation();

  useEffect(() => {
    const calculateTimeLeft = () => {
      // Текущее время в Москве
      const currentTime = moment.tz("Europe/Moscow");
      // Время из пропсов, интерпретируемое в часовом поясе +3
      const createdAtTime = moment.tz(createdAt, "Europe/Moscow");
      // Разница во времени в секундах
      const elapsedSeconds = Math.floor(
        currentTime.diff(createdAtTime, "seconds"),
      );
      const remainingTime = Math.max(0, totalDuration - elapsedSeconds);
      setTimeLeft(remainingTime);
    };

    calculateTimeLeft();

    const timer = setInterval(() => {
      calculateTimeLeft();
    }, 1000);

    return () => clearInterval(timer);
  }, [createdAt]);

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = time % 60;
    return `${minutes < 10 ? `0${minutes}` : minutes}:${seconds < 10 ? `0${seconds}` : seconds}`;
  };

  // const progressWidth = (timeLeft / totalDuration) * 100;
  return (
    <div className="flex items-center justify-between px-2.5  rounded-lg gap-2 w-full w-full">
      {/*<div className="flex items-center w-4/5">*/}
      {/*    <div className="w-full bg-gray-200 h-1 rounded-full overflow-hidden">*/}
      {/*        <div className="bg-defaultBlue h-full transition-width duration-1000" style={{ width: `${progressWidth}%` }}></div>*/}
      {/*    </div>*/}
      {/*</div>*/}
      <div className="text-[13px] font-semibold text-gray2-light dark:text-gray2-dark">
        {t("mainBlock.timer.timeLeft")}
      </div>
      <div className="flex items-center gap-2">
        <img src={timeIcon} alt="Clock Icon" className="w-3 h-3 " />
        <span className="text-[13px] font-semibold text-grayDefault dark:text-grayDefaultSec">
          {formatTime(timeLeft)}
        </span>
      </div>
    </div>
  );
};

export default Timer;
