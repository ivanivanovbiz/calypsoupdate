#!/usr/bin/env python
"""
Найти ВСЕ отклонённые заявки пользователя и посчитать зависший долг
"""

from apps.integration.models import PaymentRequest
from apps.users.models import User
from decimal import Decimal, ROUND_HALF_UP

USER_EMAIL = "borzm.77@mail.ru"

try:
    user = User.objects.get(email=USER_EMAIL)
    
    # Все отклонённые заявки этого пользователя
    rejected_payments = PaymentRequest.objects.filter(
        bank_details__user=user,
        status='rejected'
    ).order_by('-created_at')
    
    print("\n" + "="*70)
    print(f"ВСЕ ОТКЛОНЁННЫЕ ЗАЯВКИ ПОЛЬЗОВАТЕЛЯ: {user.full_name}")
    print("="*70)
    print(f"Всего отклонённых заявок: {rejected_payments.count()}\n")
    
    total_unreleased = Decimal("0.00")
    
    for p in rejected_payments:
        # Рассчитываем долг по курсу заявки
        debt = Decimal("0.00")
        try:
            amt = Decimal(p.amount or 0)
            rate = Decimal(p.rate or 0)
            if amt > 0 and rate > 0:
                debt = (amt / rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        except Exception as e:
            print(f"   ⚠️  Ошибка расчёта для {p.payment_id}: {e}")
        
        total_unreleased += debt
        
        print(f"📋 {p.payment_id}")
        print(f"   Сумма: {p.amount} {p.currency} @ {p.rate}")
        print(f"   Долг: {debt} USDT")
        print(f"   Создана: {p.created_at}")
        print()
    
    print("="*70)
    print(f"📊 ИТОГО долга от всех rejected: {total_unreleased} USDT")
    print(f"💰 Фактический долг пользователя: {user.usdt_debt} USDT")
    print(f"🔍 Разница: {abs(total_unreleased - Decimal(user.usdt_debt or 0))} USDT")
    print("="*70)
    
    if abs(total_unreleased - Decimal(user.usdt_debt or 0)) < Decimal('1.00'):
        print("\n✅ ПОДТВЕРЖДЕНО: Весь зависший долг от отклонённых заявок!")
        print("   Эти заявки НЕ освободили долг при отклонении.")
    else:
        print("\n⚠️  Есть расхождение. Возможные причины:")
        print("   1. Есть отклонённые апелляции")
        print("   2. Есть подтверждённые заявки с неправильным расчётом")
        print("   3. Ошибка в расчёте курса")

except User.DoesNotExist:
    print(f"❌ Пользователь не найден")
except Exception as e:
    print(f"❌ Ошибка: {e}")
    import traceback
    traceback.print_exc()
