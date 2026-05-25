#!/usr/bin/env python
"""
Проверка деталей отклонённых заявок для поиска причины зависшего долга
"""

from apps.integration.models import PaymentRequest
from decimal import Decimal

# ID отклонённых заявок из вывода
REJECTED_IDS = [
    "9d815cce-1fd1-4006-a40b-fcedb4200019",
    "ef68bc45-9ca1-4be8-bf5d-9de12c50fe8f",
]

print("\n" + "="*70)
print("ДЕТАЛИ ОТКЛОНЁННЫХ ЗАЯВОК")
print("="*70)

total_unreleased = Decimal("0.00")

for payment_id in REJECTED_IDS:
    try:
        p = PaymentRequest.objects.get(payment_id=payment_id)
        
        # Рассчитываем, сколько долга должно было быть освобождено
        debt_to_release = Decimal("0.00")
        if hasattr(p, "debt_reserved_usdt") and p.debt_reserved_usdt:
            debt_to_release = Decimal(p.debt_reserved_usdt)
        elif hasattr(p, "amount_usdt") and p.amount_usdt:
            debt_to_release = Decimal(p.amount_usdt)
        else:
            # Расчёт по курсу
            try:
                amt = Decimal(p.amount or 0)
                rate = Decimal(p.rate or 0)
                if amt > 0 and rate > 0:
                    debt_to_release = (amt / rate).quantize(Decimal("0.01"))
            except:
                pass
        
        total_unreleased += debt_to_release
        
        print(f"\n📋 Заявка: {p.payment_id}")
        print(f"   Статус: {p.status}")
        print(f"   Сумма: {p.amount} {p.currency}")
        print(f"   Курс: {p.rate}")
        print(f"   Долг должен был освободиться: {debt_to_release} USDT")
        print(f"   debt_reserved_usdt: {p.debt_reserved_usdt}")
        print(f"   amount_usdt: {p.amount_usdt}")
        print(f"   Создана: {p.created_at}")
        print(f"   Истекает: {p.expires_at if hasattr(p, 'expires_at') else 'N/A'}")
        
        # Проверяем, есть ли поле rejected_reason
        if hasattr(p, 'rejected_reason'):
            print(f"   Причина отклонения: {p.rejected_reason}")
        
        if hasattr(p, 'rejected_at'):
            print(f"   Отклонена: {p.rejected_at}")
            
    except PaymentRequest.DoesNotExist:
        print(f"\n❌ Заявка {payment_id} не найдена")
    except Exception as e:
        print(f"\n❌ Ошибка при обработке {payment_id}: {e}")

print("\n" + "="*70)
print(f"📊 ИТОГО долга, который должен был освободиться: {total_unreleased} USDT")
print(f"💰 Фактический зависший долг: 244.75 USDT")
print(f"🔍 Разница: {abs(total_unreleased - Decimal('244.75'))} USDT")
print("="*70)

if abs(total_unreleased - Decimal('244.75')) < Decimal('1.00'):
    print("\n✅ ВЫВОД: Эти отклонённые заявки и есть источник зависшего долга!")
    print("   Долг не был освобождён при их отклонении.")
else:
    print("\n⚠️  Возможно, есть ещё отклонённые заявки, которые не освободили долг.")
    print("   Проверьте все rejected заявки этого пользователя.")
