#!/usr/bin/env python
"""
Скрипт для проверки долга пользователя и поиска причин его накопления.
Запуск: python manage.py shell < check_debt.py
"""

from apps.users.models import User
from apps.integration.models import PaymentRequest, Appeal
from decimal import Decimal

# Укажите email пользователя для проверки
USER_EMAIL = "borzm.77@mail.ru"  # ЗАМЕНИТЕ НА РЕАЛЬНЫЙ EMAIL

try:
    user = User.objects.get(email=USER_EMAIL)
    print(f"\n{'='*60}")
    print(f"Пользователь: {user.full_name} ({user.email})")
    print(f"{'='*60}")
    
    # Текущий долг
    print(f"\n💰 Текущий долг (usdt_debt): {user.usdt_debt or 0} USDT")
    print(f"💵 Депозит (usdt_deposit): {user.usdt_deposit or 0} USDT")
    
    # Активные заявки (pending)
    active_payments = PaymentRequest.objects.filter(
        bank_details__user=user,
        status='pending'
    ).select_related('bank_details')
    
    print(f"\n📋 Активных заявок (pending): {active_payments.count()}")
    total_pending_debt = Decimal("0.00")
    for p in active_payments:
        debt = Decimal(p.debt_reserved_usdt or p.amount_usdt or 0)
        total_pending_debt += debt
        print(f"  - ID: {p.payment_id}, Сумма: {p.amount}, Долг: {debt} USDT")
    
    print(f"  Итого долг по pending: {total_pending_debt} USDT")
    
    # Активные апелляции
    active_appeals = Appeal.objects.filter(
        payment_request__bank_details__user=user,
        status__in=['received', 'under_review']
    ).select_related('payment_request')
    
    print(f"\n⚖️  Активных апелляций: {active_appeals.count()}")
    total_appeal_debt = Decimal("0.00")
    for a in active_appeals:
        debt = Decimal(a.frozen_amount_usdt or 0)
        total_appeal_debt += debt
        print(f"  - ID: {a.appeal_id}, Статус: {a.status}, Замороженная сумма: {debt} USDT")
    
    print(f"  Итого долг по апелляциям: {total_appeal_debt} USDT")
    
    # Сравнение
    expected_debt = total_pending_debt + total_appeal_debt
    actual_debt = Decimal(user.usdt_debt or 0)
    difference = actual_debt - expected_debt
    
    print(f"\n{'='*60}")
    print(f"📊 ИТОГО:")
    print(f"  Ожидаемый долг: {expected_debt} USDT")
    print(f"  Фактический долг: {actual_debt} USDT")
    print(f"  Разница (зависший долг): {difference} USDT")
    print(f"{'='*60}")
    
    if difference > 0:
        print(f"\n⚠️  ПРОБЛЕМА: Долг на {difference} USDT больше, чем должен быть!")
        print(f"   Это может быть из-за:")
        print(f"   1. Отклонённых заявок без освобождения долга")
        print(f"   2. Отклонённых апелляций без освобождения долга")
        print(f"   3. Истёкших заявок, которые не обработала задача expire_payment_request")
    elif difference < 0:
        print(f"\n⚠️  СТРАННО: Долг на {abs(difference)} USDT меньше, чем должен быть!")
    else:
        print(f"\n✅ Всё в порядке: долг соответствует активным заявкам и апелляциям")
    
    # Последние обработанные заявки
    print(f"\n📜 Последние 5 обработанных заявок:")
    recent = PaymentRequest.objects.filter(
        bank_details__user=user,
        status__in=['paid', 'rejected']
    ).order_by('-created_at')[:5]
    
    for p in recent:
        print(f"  - ID: {p.payment_id}, Статус: {p.status}, Сумма: {p.amount}, Создана: {p.created_at}")

except User.DoesNotExist:
    print(f"❌ Пользователь с email '{USER_EMAIL}' не найден!")
except Exception as e:
    print(f"❌ Ошибка: {e}")
    import traceback
    traceback.print_exc()
