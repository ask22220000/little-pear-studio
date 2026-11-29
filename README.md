# AURUM ATELIER — دار أوروم لتوليد وتعديل الصور بالذكاء الاصطناعي

تطبيق ويب ذكي واحترافي بواجهة ثلاثية الأبعاد سلسة (WebGL Three.js + 3D CSS Perspective) وألوان فاخرة (الأسود الأوبسيديان والذهب الشمباني)، يستخدم حزمة **`cloudflare` (`npm install cloudflare`)** الرسمية في الخادم الخلفي (`Backend`) للوصول المجاني والآمن إلى نماذج **Cloudflare Workers AI**.

## الأمان وحماية المفاتيح
- جميع مفاتيح Cloudflare (`CLOUDFLARE_ACCOUNT_ID` و`CLOUDFLARE_API_TOKEN`) محفوظة ومؤمّنة بالكامل داخل الخادم الخلفي في ملف `.env` ولا تُعرض أو تُخزّن أو تُرسل من الواجهة الأمامية إطلاقاً.

## التشغيل

1. انسخ `.env.example` إلى `.env` وأضف بياناتك المجانية من لوحة Cloudflare:
   ```env
   CLOUDFLARE_ACCOUNT_ID=your_account_id
   CLOUDFLARE_API_TOKEN=your_workers_ai_token
   ```
   *(تمنحك Cloudflare حتى 10,000 Neuron يومياً مجاناً بدون بطاقة ائتمان).*

2. تشغيل بيئة التطوير (الواجهة + الخادم معاً):
   ```bash
   npm run dev
   ```

3. أو بناء التطبيق وتشغيله كخادم متكامل:
   ```bash
   npm run build
   npm start
   ```
