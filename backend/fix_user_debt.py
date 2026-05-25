"""
Скрипт для пересчёта долга пользователя.

Если у пользователя все заявки уже завершены (paid/rejected), 
но долг всё ещё висит - это баг рассинхронизации.

Запуск:
    python manage.py shell < fix_user_debt.py
    
Или в shell:
    exec(open('fix_user_debt.py').read())
"""

import os
import django

# Если запускаете напрямую (не через shell)
if not os.environ.get('DJANGO_SETTINGS_MODULE'):
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'core.settings')
    django.setup()

from decimal import Decimal
from apps.users.models import User
from apps.integration.models import PaymentRequest
from django.db.models import Sum

# ===============================================
# УКАЖИТЕ EMAIL ИЛИ ID ПОЛЬЗОВАТЕЛЯ
# ===============================================
USER_EMAIL = None  # Например: "worker@example.com"
USER_ID = None     # Или ID пользователя


def get_user():
    """Получить пользователя по email или id"""
    if USER_EMAIL:
        return User.objects.get(email=USER_EMAIL)
    elif USER_ID:
        return User.objects.get(pk=USER_ID)
    else:
        # Покажем всех с ненулевым долгом
        users_with_debt = User.objects.filter(usdt_debt__gt=0)
        print("\n=== Пользователи с ненулевым долгом ===")
        for u in users_with_debt:
            print(f"  ID={u.pk}, Email={u.email}, Долг={u.usdt_debt} USDT")
        if users_with_debt.count() == 1:
            return users_with_debt.first()
        raise ValueError("Укажите USER_EMAIL или USER_ID в скрипте!")


def analyze_user_debt(user):
    """Анализ долга пользователя"""
    print(f"\n{'='*60}")
    print(f"АНАЛИЗ ДОЛГА: {user.full_name} ({user.email})")
    print(f"{'='*60}")
    
    # Текущий долг
    current_debt = Decimal(user.usdt_debt or 0)
    print(f"\nТекущий долг в БД: {current_debt} USDT")
    
    # Активные заявки (pending, processing, appeal) на реквизиты пользователя
    ACTIVE_STATUSES = ["pending", "processing", "appeal", "paid"]
    
    active_requests = PaymentRequest.objects.filter(
        bank_details__user=user,
        status__in=ACTIVE_STATUSES
    ).select_related('bank_details')
    
    print(f"\n--- Активные заявки ({ACTIVE_STATUSES}) ---")
    total_active_debt = Decimal(0)
    
    for pr in active_requests:
        # Определяем сумму долга
        if hasattr(pr, 'debt_reserved_usdt') and pr.debt_reserved_usdt:
            debt_usdt = Decimal(pr.debt_reserved_usdt)
        elif hasattr(pr, 'amount_usdt') and pr.amount_usdt:
            debt_usdt = Decimal(pr.amount_usdt)
        elif pr.rate and Decimal(pr.rate) > 0:
            debt_usdt = (Decimal(pr.amount) / Decimal(pr.rate)).quantize(Decimal("0.01"))
        else:
            debt_usdt = Decimal(0)
        
        total_active_debt += debt_usdt
        print(f"  {pr.payment_id[:8]}... | статус={pr.status:12} | сумма={pr.amount} RUB | долг={debt_usdt} USDT")
    
    if not active_requests.exists():
        print("  (нет активных заявок)")
    
    print(f"\nСУММА долга по активным заявкам: {total_active_debt} USDT")
    
    # Все pending (только pending должны учитываться в долге)
    pending_only = PaymentRequest.objects.filter(
        bank_details__user=user,
        status="pending"
    )
    
    pending_debt = Decimal(0)
    for pr in pending_only:
        if hasattr(pr, 'debt_reserved_usdt') and pr.debt_reserved_usdt:
            pending_debt += Decimal(pr.debt_reserved_usdt)
        elif hasattr(pr, 'amount_usdt') and pr.amount_usdt:
            pending_debt += Decimal(pr.amount_usdt)
        elif pr.rate and Decimal(pr.rate) > 0:
            pending_debt += (Decimal(pr.amount) / Decimal(pr.rate)).quantize(Decimal("0.01"))
    
    print(f"\nДолг только по PENDING заявкам: {pending_debt} USDT")
    
    # Расхождение
    discrepancy = current_debt - pending_debt
    print(f"\n{'='*60}")
    print(f"РАСХОЖДЕНИЕ: {discrepancy} USDT")
    if discrepancy > 0:
        print(f"⚠️  ДОЛГ ЗАВЫШЕН на {discrepancy} USDT (нужно уменьшить)")
    elif discrepancy < 0:
        print(f"⚠️  ДОЛГ ЗАНИЖЕН на {abs(discrepancy)} USDT")
    else:
        print(f"✅ Долг корректен")
    print(f"{'='*60}")
    
    return current_debt, pending_debt, discrepancy


def fix_user_debt(user, dry_run=True):
    """Исправить долг пользователя"""
    current_debt, correct_debt, discrepancy = analyze_user_debt(user)
    
    if discrepancy == 0:
        print("\n✅ Исправление не требуется.")
        return
    
    if dry_run:
        print(f"\n🔧 [DRY RUN] Долг будет изменён: {current_debt} -> {correct_debt}")
        print("   Для реального исправления вызовите fix_user_debt(user, dry_run=False)")
    else:
        print(f"\n🔧 ИСПРАВЛЕНИЕ...")
        old_debt = user.usdt_debt
        user.usdt_debt = correct_debt
        user.save(update_fields=['usdt_debt'])
        print(f"✅ Долг изменён: {old_debt} -> {user.usdt_debt} USDT")


if __name__ == '__main__' or True:
    try:
        user = get_user()
        analyze_user_debt(user)
        
        # Раскомментируйте для исправления:
        # fix_user_debt(user, dry_run=False)
        
    except Exception as e:
        print(f"Ошибка: {e}")
