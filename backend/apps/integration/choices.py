# api/choices.py

API_TOKEN_SCOPES = (
    ('read_bank_details', 'Read Bank Details'),
    ('submit_payment', 'Submit Payment'),
    ('submit_appeal', 'Submit Appeal'),
)

PAYMENT_STATUS_CHOICES = (
    ('pending', 'Заявка в ожидании'),
    ('checking', 'На проверке'),
    ('approved', 'Заявка одобрена'),
    ('rejected', 'Заявка отклонена'),
    ('expired', 'Срок заявки истек'),
    ('paid', 'Оплата произведена'),
    ('dispute', 'Спор'),
)

APPEAL_STATUS_CHOICES = (
    ('received', 'Апелляция получена'),
    ('under_review', 'Апелляция рассматривается'),
    ('resolved', 'Апелляция решена'),
    ('rejected', 'Апелляция отклонена'),
    ('paid', 'Апелляция Оплачена'),
)
