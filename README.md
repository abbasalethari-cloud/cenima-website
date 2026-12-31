# Cinema Ticket System (Offline / Local-First Edition)

نظام حجز تذاكر السينما الكامل يعمل محلياً بالكامل (Offline / Local-First) بدون الحاجة لإنترنت أو خدمات خارجية، مع قاعدة بيانات **SQLite** محفوظة على القرص (`server/data/cinema.db`).

## المميزات
- **وضع أوفلاين كامل**: الأيقونات (`boxicons`) والصور الافتراضية محفوظة محلياً داخل المشروع. الدفع يعمل في وضع المحاكاة المحلي `mock` جاهز للعرض (ويمكن تفعيل Stripe الحقيقي لاحقاً من `.env`).
- **مكتبة أفلام فارغة افتراضياً**: يبدأ الموقع بدون أي أفلام وهمية، وتظهر رسالة "لا توجد أفلام معروضة حالياً" حتى يقوم الـ Admin بإضافة الأفلام ورفع صورها وتحديد أوقات العرض والأسعار.
- **نظام صلاحيات (`owner` / `admin` / `user`)**:
  - التسجيل العام يمنح صلاحية `user` فقط.
  - حساب `owner` المحدد في `.env` هو الوحيد القادر على منح أو سحب صلاحية `admin`.
- **نظام الباركود والتذاكر (`valid` / `used`)**:
  - يُولَّد لكل تذكرة كود باركود فريد (`TKT-...`).
  - يستطيع الـ Admin التحقق من التذكرة عبر الباركود وتغيير حالتها إلى `used` لمنع الاستخدام المزدوج.
- **نظام القسائم والخصومات (`Vouchers`)**:
  - إنشاء وتفعيل/تعطيل وحذف القسائم من لوحة الـ Admin (نسبة مئوية `%` أو مبلغ ثابت، تاريخ انتهاء، وحد أقصى للاستخدام).

## التشغيل السريع أوفلاين

### 1. إنشاء ملف الإعدادات `.env`
في **Command Prompt (CMD)**:
```cmd
copy .env.example .env
notepad .env
```
أو في **PowerShell**:
```powershell
Copy-Item .env.example .env
notepad .env
```
اضبط على الأقل:
```env
PAYMENT_PROVIDER_MODE=mock
OWNER_EMAIL=owner@cinema.local
OWNER_PASSWORD=YourStrongPassword123
OWNER_NAME=Cinema Owner
```

### 2. تشغيل الواجهة الأمامية والسيرفر الخلفي بأمر واحد
```cmd
npm run start:offline
```
- الواجهة الأمامية: `http://localhost:5173/cenima-website/`
- السيرفر الخلفي: `http://localhost:4000/api`

### 3. تفعيل الدفع الحقيقي عبر Stripe لاحقاً (اختياري)
غيّر `PAYMENT_PROVIDER_MODE=stripe` في `.env` وأضف:
```env
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

## الاختبارات والبناء
```cmd
npm test
npm run build
```
