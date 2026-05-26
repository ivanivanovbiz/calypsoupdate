export const STATUS_LABELS_RU = {
  approved: "Успешно",
  completed: "Успешно",
  confirmed: "Успешно",
  paid: "Успешно",
  resolved: "Успешно",
  success: "Успешно",

  created: "В процессе",
  new: "В процессе",
  pending: "В процессе",
  process: "В процессе",
  processing: "В процессе",
  checking: "На проверке",

  canceled: "Отменен",
  cancelled: "Отменен",
  declined: "Отменен",
  fail: "Отменен",
  failed: "Отменен",
  rejected: "Отменен",

  expired: "Истек срок",

  appeal: "Спор",
  dispute: "Спор",
};

export const statusLabelRu = (status) => {
  const key = String(status || "").trim().toLowerCase();
  return STATUS_LABELS_RU[key] || status || "—";
};

export const makeStatusOption = (value) => ({
  value,
  label: value ? statusLabelRu(value) : "Все статусы",
});
