import React, { useState } from 'react';
import styles from './BankList.module.scss';
import sber from "../../../assets/icons/banks/sber.svg";
import tinkoff from "../../../assets/icons/banks/tinkoff.svg";
import raif from "../../../assets/icons/banks/raif.svg";
import otkritie from "../../../assets/icons/banks/otkritie.svg";
import alfa from "../../../assets/icons/banks/alfa.svg";
import renessans from "../../../assets/icons/banks/renessans.svg";
import rosbank from "../../../assets/icons/banks/rosbank.svg";
import otp from "../../../assets/icons/banks/otp.svg";
import ozon from "../../../assets/icons/banks/ozon.svg";
import psb from "../../../assets/icons/banks/psb.svg";
import rnkb from "../../../assets/icons/banks/rnkb.svg";
import rosselhoz from "../../../assets/icons/banks/rosselhoz.svg";
import sinara from "../../../assets/icons/banks/sinara.svg";
import sovkom from "../../../assets/icons/banks/sovkom.svg";
import gazprom from "../../../assets/icons/banks/gazprom.svg";
import zhivago from "../../../assets/icons/banks/zhivago.svg";
import uralsib from "../../../assets/icons/banks/uralsib.svg";
import yandex from "../../../assets/icons/banks/yandex.svg";
import solid from "../../../assets/icons/banks/solid.svg";
import klyukva from "../../../assets/icons/banks/klyukva.svg";
import mts_money from "../../../assets/icons/banks/mts_money.svg";
import akbars from "../../../assets/icons/banks/akbars.svg";
import chel from "../../../assets/icons/banks/chel.svg";
import mts from "../../../assets/icons/banks/mts.svg";
import prim from "../../../assets/icons/banks/prim.svg";
import khlynov from "../../../assets/icons/banks/khlynov.svg";
import fora from "../../../assets/icons/banks/fora.svg";
import europe from "../../../assets/icons/banks/europe.svg";
import novikom from "../../../assets/icons/banks/novikom.svg";
import expo from "../../../assets/icons/banks/expo.svg";
import amobile from "../../../assets/icons/banks/amobile.svg";
import wb from "../../../assets/icons/banks/wb.svg";
import pochta from "../../../assets/icons/banks/pochta.svg";
import spb from "../../../assets/icons/banks/spb.svg";
import mkb from "../../../assets/icons/banks/mkb.svg";
import domrf from "../../../assets/icons/banks/domrf.svg";
import tsifra from "../../../assets/icons/banks/tsifra.svg";
import zenit from "../../../assets/icons/banks/zenit.svg";
import elplat from "../../../assets/icons/banks/elplat.svg";
import unicredit from "../../../assets/icons/banks/unicredit.svg";
import rsb from "../../../assets/icons/banks/rsb.svg";
import yumoney from "../../../assets/icons/banks/yumoney.svg";
import spb_bank from "../../../assets/icons/banks/spb_bank.svg";
import bks from "../../../assets/icons/banks/bks.svg";
import niko from "../../../assets/icons/banks/niko.svg";
import unistream from "../../../assets/icons/banks/unistream.svg";
export const banks = [
    { name: "Сбербанк", logo: sber },
    { name: "Т-Банк (Тинькофф)", logo: tinkoff },
    { name: "Райффайзен банк", logo: raif },
    { name: "Открытие", logo: otkritie },
    { name: "Альфа-банк", logo: alfa },
    { name: "Ренессанс Банк", logo: renessans },
    { name: "Росбанк", logo: rosbank },
    { name: "ОТП Банк", logo: otp },
    { name: "Озон Банк", logo: ozon },
    { name: "Промсвязьбанк", logo: psb },
    { name: "РНКБ", logo: rnkb },
    { name: "Россельхозбанк", logo: rosselhoz },
    { name: "Синара банк", logo: sinara },
    { name: "Совкомбанк", logo: sovkom },
    { name: "Газпромбанк", logo: gazprom },
    { name: "Живаго банк", logo: zhivago },
    { name: "Уралсиб банк", logo: uralsib },
    { name: "Яндекс Банк", logo: yandex },
    { name: "Клюква", logo: klyukva },
    { name: "МТС Деньги", logo: mts_money },
    { name: "Ак Барс Банк", logo: akbars },
    { name: "Челиндвестбанк", logo: chel },
    { name: "МТС Банк", logo: mts },
    { name: "Примсоцбанк", logo: prim },
    { name: "Банк Хлынов", logo: khlynov },
    { name: "ФОРА-Банк", logo: fora },
    { name: "Кредит Европа Банк", logo: europe },
    { name: "Новиком", logo: novikom },
    { name: "Экспобанк", logo: expo },
    // { name: "А-Мобайл", logo: amobile }, // Commented in map
    { name: "Вайлдберриз Банк", logo: wb },
    { name: "Почта Банк", logo: pochta },
    { name: "СПБ Банк", logo: spb },
    { name: "Московский кредитный банк", logo: mkb },
    { name: "ДОМ.РФ", logo: domrf },
    { name: "Цифра банк", logo: tsifra },
    { name: "Банк ЗЕНИТ", logo: zenit },
    { name: "ЭЛПЛАТ", logo: elplat },
    { name: "ЮниКредит Банк", logo: unicredit },
    { name: "Русский стандарт", logo: rsb },
    { name: "ЮMoney", logo: yumoney },
    { name: "Банк 'Санкт-Петербург'", logo: spb_bank },
    // { name: "БКС Банк", logo: bks }, // Commented in map
    // { name: "НИКО-БАНК", logo: niko }, // Commented in map
    { name: "Юнистрим", logo: unistream }
];

const BankList = () => {
    const [selectedBanks, setSelectedBanks] = useState([]);

    const toggleBank = (bankName) => {
        setSelectedBanks((prev) =>
            prev.includes(bankName)
                ? prev.filter((name) => name !== bankName)
                : [...prev, bankName]
        );
    };

    return (
        <div className={styles.bankListContainer}>
            <h3 className={styles.title}>Банки</h3>
            <ul className={styles.bankList}>
                {banks.map((bank) => (
                    <li key={bank.name} className={styles.bankItem}>
                        <label className={styles.bankLabel}>
                            <input
                                type="checkbox"
                                checked={selectedBanks.includes(bank.name)}
                                onChange={() => toggleBank(bank.name)}
                                className={styles.checkbox}
                            />
                            <img src={bank.logo} alt={bank.name} className={styles.bankLogo} />
                            <span className={styles.bankName}>{bank.name}</span>
                        </label>
                    </li>
                ))}
            </ul>
        </div>
    );
};

export default BankList;