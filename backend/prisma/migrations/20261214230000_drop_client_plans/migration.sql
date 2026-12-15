-- Клиентские тарифы платформы (Base / Medium / Pro) убраны: приложение для клиента бесплатное,
-- чат и питание открывает только оплаченный тариф тренера. Удаляем их платежи.
DELETE FROM "payments" WHERE "kind" = 'client_plan';

-- Значение по умолчанию больше не должно указывать на удалённый вид платежа.
ALTER TABLE "payments" ALTER COLUMN "kind" DROP DEFAULT;
ALTER TABLE "payments" ALTER COLUMN "product_code" DROP DEFAULT;
