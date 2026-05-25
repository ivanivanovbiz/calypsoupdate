#!/usr/bin/env python
"""
Скрипт для поиска пользователей с зависшим долгом.
Только показывает информацию, НЕ вносит изменения в БД.

Запуск: python manage.py shell < fix_stuck_debt.py
"""

from apps.users.models import User
from apps.integration.models import PaymentRequest, Appeal
from decimal import Decimal

print("\n" + "="*70)
print("ПОИСК ПОЛЬЗОВАТЕЛЕЙ С ЗАВИСШИМ ДОЛГОМ")
print("="*70 + "\n")

# Находим всех пользователей с долгом
users_with_debt = User.objects.filter(usdt_debt__gt=0).select_related()

total_stuck = Decimal("0.00")
users_with_stuck_debt = 0

for user in users_with_debt:
    # Считаем ожидаемый долг от активных заявок
    active_payments = PaymentRequest.objects.filter(
        bank_details__user=user,
        status='pending'
    )
    
    pending_debt = Decimal("0.00")
    for p in active_payments:
        try:
            amt = Decimal(p.amount or 0)
            rate = Decimal(p.rate or 0)
            if amt > 0 and rate > 0:
                pending_debt += (amt / rate).quantize(Decimal("0.01"))
        except:
            pass
    
    # Считаем ожидаемый долг от активных апелляций
    active_appeals = Appeal.objects.filter(
        payment_request__bank_details__user=user,
        status__in=['received', 'under_review']
    )
    
    appeal_debt = Decimal("0.00")
    for a in active_appeals:
        appeal_debt += Decimal(a.frozen_amount_usdt or 0)
    
    expected_debt = pending_debt + appeal_debt
    actual_debt = Decimal(user.usdt_debt or 0)
    stuck_debt = actual_debt - expected_debt
    
    if stuck_debt > Decimal("0.01"):  # Есть зависший долг (больше 1 цента)
        print(f"👤 {user.full_name} ({user.email})")
        print(f"   ID пользователя: {user.id}")
        print(f"   Фактический долг: {actual_debt} USDT")
        print(f"   Должен быть долг: {expected_debt} USDT")
        print(f"   Зависший долг: {stuck_debt} USDT")
        print(f"   Активных заявок (pending): {active_payments.count()}")
        print(f"   Активных апелляций: {active_appeals.count()}")
        print()
        
        total_stuck += stuck_debt
        users_with_stuck_debt += 1

print("="*70)
print(f"📊 ИТОГО:")
print(f"   Пользователей с зависшим долгом: {users_with_stuck_debt}")
print(f"   Общая сумма зависшего долга: {total_stuck} USDT")
print("="*70)

if users_with_stuck_debt > 0:
    print("\n💡 Для очистки долга выполните вручную для каждого пользователя:")
    print("   user = User.objects.get(id=<USER_ID>)")
    print("   user.usdt_debt = Decimal('<EXPECTED_DEBT>')")
    print("   user.save(update_fields=['usdt_debt'])")
else:
    print("\n✅ Зависшего долга не обнаружено!")

