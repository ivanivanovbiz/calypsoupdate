import homeIcon       from "@/assets/icons/menu/home.svg";
import requisites     from "@/assets/icons/menu/requisites.svg";
import deals          from "@/assets/icons/menu/deals.svg";
import appeals        from "@/assets/icons/menu/appeals.svg";
import finances       from "@/assets/icons/menu/finances.svg";
import statistics     from "@/assets/icons/menu/statistics.svg";
import notifications  from "@/assets/icons/menu/notifications.svg";
import puls           from "@/assets/icons/puls.svg";
import application    from "@/assets/icons/menu/application.svg";
import settings       from "@/assets/icons/menu/settings.svg";
import logIcon        from "@/assets/icons/menu/log.svg";
import rpIcon         from "@/assets/icons/menu/settings.svg";
import { basePathByRole } from "@/helpers/paths";

export const getMenuByRole = (user) => {
  const base = basePathByRole(user);
  const menu = [];

  if (user?.role === "worker") {
    menu.push(
      { id:1, path:`${base}/`,               name:"Главная",     icon:homeIcon },
      { id:2, path:`${base}/requisites`,     name:"Реквизиты",   icon:requisites },
      { id:8, path:`${base}/payment-requests`, name:"Сделки", icon:rpIcon },
      // { id:3, path:`${base}/transactions`,   name:"Сделки",      icon:deals },
      { id:4, path:`${base}/appeals`,        name:"Апелляции",   icon:appeals },
      { id:5, path:`${base}/finances`,       name:"Финансы",     icon:finances },
      { id:6, path:`${base}/statistics`,     name:"Статистика",  icon:statistics },
      { id:7, path:`${base}/notifications`,  name:"Уведомления", icon:notifications },
    );
  }

  if (user?.role === "admin" || user?.role === "superadmin") {
    menu.push(
      { id:1, path:`${base}/`,               name:"Пользователи", icon:homeIcon },
      { id:2, path:`${base}/analytics`,      name:"Аналитика",    icon:puls },
      { id:3, path:`${base}/requisite`,      name:"Реквизиты",    icon:requisites },
      { id:4, path:`${base}/notifications`,  name:"Уведомления",  icon:notifications },
      { id:5, path:`${base}/appeals`,        name:"Апелляции",    icon:appeals },
      // { id:6, path:`${base}/application`,    name:"Заявки",       icon:application },
      { id:7, path:`${base}/logs`,           name:"Логи",         icon:logIcon },
      // { id:9, path:`${base}/payment-requests`, name:"Заявки на оплату", icon:rpIcon },
    );
    if (user?.role === "superadmin") {
      menu.push({ id:13, path:`${base}/transactions`, name:"Все транзакции", icon:deals });
      menu.push({ id:10, path:`${base}/merchants`, name:"Мерчанты", icon:settings });
      menu.push({ id:14, path:`${base}/methods`, name:"Методы мерчанта", icon:settings });
      menu.push({ id:12, path:`${base}/partners`, name:"Провайдеры", icon:settings });
      menu.push({ id:11, path:`${base}/settings`, name:"Настройки", icon:settings });
    }
  }

  if (user?.role === "merchant") {
    menu.push(
      { id:1, path:`${base}/`, name:"Профиль", icon:homeIcon },
      { id:2, path:`${base}/transactions`, name:"Транзакции", icon:deals },
      { id:3, path:`${base}/wallet`, name:"Кошелек", icon:finances },
    );
  }

  if (user?.role === "partner") {
    menu.push(
      { id:1, path:`${base}/`,             name:"Профиль",     icon:homeIcon },
      { id:2, path:`${base}/transactions`, name:"Транзакции",  icon:deals },
    );
  }

  return menu;
};
