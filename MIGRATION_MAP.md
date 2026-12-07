# MIGRATION_MAP — من مخطط `boy_id` / `teacher_id` إلى `persons` + `user_assignments`

> هذا الملف هو مرجع الترحيل: يقارن `src/lib/endpoints.js` القديم بالـ API الفعلي في
> `back_fasly`، ويشرح الشكل القانوني (canonical) الذي تعمل به الواجهة الآن،
> ويسجّل كل ما تأجّل أو تغيّر مع السبب، ثم «أسئلة للباك اند» التي لم نخمّنها.

---

## 0. القاعدة الحاكمة للـ ID

- كل صف في الواجهة يمثّل **assignment** (`user_assignments.id`)، وليس شخصًا ولا
  صفًا قديمًا في `boys` / `teachers`.
- اسم الحقل القانوني هو `assignmentId`، ويُستخدم في:
  - مفاتيح React (`key={row.assignmentId}`)
  - روابط الصفحات (`?boy=assignmentId`، `/class/:classId/...`)
  - كل طلب/بارامتر يخصّ «الولد» أو «الخادم».
- `personId` يُستخدم **فقط** مع `/persons/{person_id}` (بيانات الشخص المشتركة).
- لا يوجد `id` ملتبس في صفوف الدليل؛ الحقل الوحيد المسموح باسم `id` هو
  `personId` أو `assignmentId` صراحةً. سجلّات الحضور/الافتقاد/المهام تحتفظ
  بـ `id` الخاص بالسجل نفسه (record id) لأنه ليس assignment.
- أسماء المتغيّرات: `boyAssignmentId`، `teacherAssignmentId`، `personId`.
  لا `boyId` / `teacherId` / `boy_id` / `teacher_id` في الواجهة.
- الاستثناء الوحيد المسموح هو **حدود الشبكة** داخل `src/lib/endpoints.js`، حيث
  يترجم الـ adapter أسماء الباك اند القديمة (`boy_id`, `teacher_id`,
  `boy_name` …) إلى الشكل القانوني. هذه الأسماء موثّقة هناك كعقد API ولا
  تتسرّب لأي شاشة.

---

## 1. مقارنة `endpoints.js` القديم بالـ API الفعلي

| الواجهة القديمة | الحالة الفعلية في الباك اند | الترجمة الجديدة |
|---|---|---|
| `BoyAPI.list/get/create/update/remove` → `/boys` | **غير موجود**. لا يوجد router لـ `/boys`. | `BoyAPI` أصبح طبقة رقيقة فوق `PersonAPI` + `AssignmentAPI` + `/groups`، مفلترة على دور `BOY`. |
| `TeacherAPI.list/get/create/update/remove` → `/teachers` | **غير موجود**. لا يوجد router لـ `/teachers`. | `TeacherAPI` طبقة رقيقة فوق `PersonAPI` + `AssignmentAPI` + `/groups`، مفلترة على `TEACHER` / `ADMIN`. |
| `TeacherAPI.me` / `updateMe` → `/teachers/me` | **غير موجود**. | بيانات الخادم نفسه تأتي من `/auth/me` + `/persons/{person_id}`؛ التعديل عبر `/persons/{person_id}`. |
| `/boys/duplicate-names` | **غير موجود**. | كشف التكرار أصبح **client-side** على `/persons/directory` (اسم/تليفون/رقم قومي). |
| `/boys/import`, `/boys/template`, `/boys/export` | **غير موجودة**. | مؤجّلة. أدوات الاستيراد/التصدير معطّلة برسالة عربية، ومذكورة في «أسئلة للباك اند». استيراد/تصدير **المجموعات** يعمل (الباك اند يوفّره). |
| `/teachers/import`, `/teachers/template`, `/teachers/export` | **غير موجودة**. | مؤجّلة بنفس الطريقة. |
| `ServantTripAPI` → `/servant-trips` | **غير موجود**. | مؤجّلة/مخفية. الرحلات الحالية تُدار عبر `/trips` مع `target_type`. |
| `ServantTripSubscriptionAPI` → `/servant-trip-subscriptions` | **غير موجود**. | مؤجّلة/مخفية. |
| `TeacherFollowUpAPI` → `/teacher-follow-ups` | **غير موجود**. | أصبحت alias لـ `/follow-ups` مع `subject_type=servant` (و`subject_teacher_id` = assignment الخادم). |
| `AttendAPI` | `/attendance` موجود. الطلب/الرد يستخدم `user_assignment_id`. | `AttendAPI` يترجم `assignmentId ↔ user_assignment_id` ويكشف `assignmentId` للشاشات. |
| `GroupAPI` | `/groups` موجود. حقول `teacher_id` / `boy_id` في الطلب والرد **هي assignment IDs**. | `GroupAPI` يحوّل الشكل إلى `teacherAssignmentId` / `assignmentId` / `fullName`. |
| `FollowUpAPI` | `/follow-ups` موجود. الرد يحمل `teacher_assignment_id` / `boy_assignment_id` (والقديم مشتق). | الطلب الجديد يستخدم `teacher_assignment_id` / `boy_assignment_id` مباشرة. |
| `CheckAPI` | `/teacher-checks` موجود. إنشاء مفرد/جماعي لا يزال يطلب `teacher_id` (وهو assignment ID). | `CheckAPI` يرسل `teacher_id` عند الحدود فقط، ويكشف `teacherAssignmentId` للشاشات. |
| `TaskValueAPI` | `/task-values` موجود. الرد يحمل `boy_assignment_id`. | يكشف `assignmentId` (و`boyName`). |
| `SubscriptionAPI` | `/subscriptions` موجود. الرد يحمل `boy_assignment_id` / `teacher_assignment_id`. | يكشف `assignmentId` / `teacherAssignmentId` / `boyName` / `teacherName` / `tripName`. |
| `TripAPI` | `/trips` موجود مع `target_type` (`boy|teacher`). | كما هو؛ نُبقي `target_type`. |
| `trip-attendance` | `/trip-attendance` موجود. الرد/الشيت يحمل `boy_assignment_id` / `teacher_assignment_id` / `assignment_id`. | يكشف `assignmentId` / `personId`. |
| `DashboardAPI.boyProfile` → `/dashboard/boys/{boy_id}` | موجود، والبارامتر **assignment ID**. | `DashboardAPI.boyProfile(assignmentId)`. |
| `DashboardAPI.teachers` / `summary` / `birthdays` | موجودة وتعمل على assignments داخليًا. | كما هي مع أسماء حقول قانونية عند الحاجة. |
| `LocationAPI` → `/locations/boys/{boy_id}` / `/teachers/{teacher_id}` | موجودة، والبارامتر **assignment ID**، ولا يوجد مسار موحّد للشخص. | `LocationAPI` يبقى مسارين (ولد/خادم) لكن المتغيّر `assignmentId`. «نقاط بدون موقع» تعمل على `person` لأن الإحداثيات على `persons`. |
| `AuthAPI.createUser` → `/auth/users` مع `teacher_id` / `boy_id` | موجود ويقبل الحقول القديمة (وهي assignment IDs). | يُبقى عند الحدود فقط؛ حسابات جديدة تُربط بـ `person_id` أولًا. |
| `SeedAPI.demo` | `/seed` موجود. | كما هو. |

---

## 2. الشكل القانوني (canonical) الذي تعمل به الواجهة

### 2.1 صف الدليل (ولد أو خادم)

```js
{
  assignmentId, personId, roleId, roleName, classId, className, churchId, isActive,
  fullName, gender, birthDate, phone, phone2, zone, address, lat, lng,
  fatherName, nationalId, skills, note, issueFlag, lastVisitDate,
  // إضافات المجموعة/الحضور عند توفرها
  teacherAssignmentId, teacherName, present, absent, percent, lastFollowup
}
```

- `roleName`: `'user'` (ولد) | `'teacher'` | `'admin'` | `'general_admin'` | `'abona'` | `'super_admin'`.
- `teacherAssignmentId`: مجموعة الخادم المسؤول عن الولد (assignment ID).
- `lat` / `lng` مأخوذة من `latitude` / `longitude` في `/persons`.

### 2.2 الشخص (Person)

```js
{ personId, churchId, fullName, gender, birthDate, phone, phone2, zone, address,
  lat, lng, fatherName, nationalId, skills, note, issueFlag, lastVisitDate }
```

### 2.3 المجموعة

```js
{
  teacherAssignmentId, teacherName, phone, classId, note, boysCount,
  boys: [{ assignmentId, fullName, phone, issueFlag, note,
           present, absent, percent, lastFollowup }]
}
```

`/groups` كذلك يعيد `unassigned` و`unassignedCount`.

### 2.4 سجلّات التشغيل

- الحضور: `{ id, assignmentId, classId, date, present, liturgy, note }`
- الافتقاد: `{ id, teacherAssignmentId, boyAssignmentId, subjectTeacherAssignmentId?, classId, actionDate, status, note }`
- المهام: `{ id, taskId, taskName, assignmentId, fullName, actionDate, received }`
- الاشتراكات: `{ id, assignmentId, teacherAssignmentId, teacherName, tripId, type, value, boyName, tripName, note }`

---

## 3. تدفّق الدليل (Directory)

`src/lib/adapters.js` + `DirectoryAPI` يقرأون بالتوازي:

1. `GET /persons`
2. `GET /user-assignments`
3. `GET /classes`
4. `GET /groups` (عند توفره لهذا الحساب)

ثم يدمجون الصفوف:

- كل `user_assignment` ← صف دليل.
- الشخص يأتي من `/persons` بالـ `person_id`.
- اسم الفصل من `/classes`.
- بيانات المجموعة/الحضور/آخر افتقاد من `/groups` بالـ `boy_id` (وهو assignment).
- `BoyAPI` = الصفوف ذات `roleName === 'user'`.
- `TeacherAPI` = الصفوف ذات `roleName ∈ {'teacher','admin'}`.

### 3.1 إنشاء ولد/خادم (بحث قبل الإنشاء)

1. تبحث الشاشة في `PersonAPI.directory()` (أو `/persons`) بالاسم/التليفون/الرقم القومي.
2. إن وُجد شخص:
   - تُنشأ **assignment جديدة** فقط (`POST /user-assignments`).
   - إن كان ولدًا واختير خادم: `POST /groups/assign`.
3. إن لم يوجد: `POST /persons` ثم `POST /user-assignments` (ثم المجموعة للولد).
4. التعديل يفصل بين:
   - **تعديل الشخص**: `PATCH /persons/{person_id}` (اسم، تليفونات، منطقة، رقم قومي، مهارات، ملاحظة، flag).
   - **تعديل الـ assignment**: `PATCH /user-assignments/{assignmentId}` (الفصل، `is_active`).
   - **إنهاء الارتباط**: `PATCH /user-assignments/{assignmentId}` بـ `{is_active:false}`.
   - **حذف الشخص نهائيًا**: `DELETE /persons/{person_id}` (يبقى منفصلًا وبتأكيد واضح).

---

## 4. الصلاحيات والأدوار (تعدد الأدوار)

- `/auth/me` يحمل `person_id`, `role` (قديم), `assignments`, `available_roles`,
  `accessible_class_ids`, `managed_class_ids`.
- الواجهة تختار **association نشط** (`activeAssignment`) من `/user-assignments`
  وتحفظه في `fasly_active_assignment_id`.
- متى ما كان للشخص أكثر من assignment، يظهر `AssignmentPicker` في الـ Topbar.
- **أسبقية الصلاحيات** (متفق عليها للتنفيذ، وتُراجع مع الباك اند):
  1. `SUPER_ADMIN` يتجاوز كل شيء (كل الكنائس/الفصول).
  2. `ABONA` يتجاوز داخل كنيسته فقط.
  3. `GENERAL_ADMIN` داخل `managed_class_ids` الخاصة به.
  4. `ADMIN` داخل `class_id` الخاصة بالـ assignment النشط.
  5. `TEACHER` داخل `class_id` الخاصة به + مجموعته.
  6. `USER` (ولد) يرى بياناته فقط.
- عند وجود عدة assignments نشطة، الصلاحيات هي **اتحاد** ما تسمح به الأدوار،
  لكن النطاق (class) محدد بالـ assignment النشط. أي شاشة تُغيّر الفصل يجب أن
  تمرّ عبر `RequireClass` للتحقق من أن الفصل ضمن `accessible_class_ids`.
- ولد لديه أيضًا assignment خادم: يظهر في شاشة الأولاد وفي شاشة الخدامين،
  وكل صف يحمل `assignmentId` مختلفًا؛ تنقّل الصفحات يميّزهما.

---

## 5. ما تأجّل أو تغيّر (ولماذا)

| الميزة | الحالة | السبب |
|---|---|---|
| استيراد/تصدير/نموذج الأولاد | **مؤجّل** | لا توجد مسارات `/boys/*` في الباك اند. |
| استيراد/تصدير/نموذج الخدامين | **مؤجّل** | لا توجد مسارات `/teachers/*` في الباك اند. |
| رحلات الخدام (`/servant-trips`) | **مؤجّل/مخفي** | لا يوجد router. البديل الحالي `/trips` مع `target_type`. |
| اشتراكات رحلات الخدام | **مؤجّل/مخفي** | لا يوجد router. |
| افتقاد الخدام كمسار مستقل | **مُعاد توجيهه** | `/teacher-follow-ups` غير موجود؛ استُبدل بـ `/follow-ups?subject_type=servant`. |
| كشف الأسماء المكرّرة من السيرفر | **client-side** | لا يوجد `/boys/duplicate-names`. |
| `LocationAPI` موحّد للشخص | **لم يُنفّذ** | الباك اند ما زال يفرّق `boys`/`teachers`؛ الإحداثيات على `persons`. |
| استيراد حسابات (`/auth/users/import`) | **لم يُغيّر** | المسار موجود ويستعمل أسماء قديمة عند الحدود. |

> ملاحظة: تحويل `boy_id`/`teacher_id` في **حدود الشبكة** يبقى في
> `src/lib/endpoints.js` فقط، لأنه عقد الباك اند الحالي. أي شاشة أو hook أو
> مكوّن لا يرى هذه الأسماء.

---

## 6. أسئلة للباك اند (لم نخمّن)

1. **استيراد/تصدير الأولاد والخدامين**: هل ستُضاف مسارات
   `/persons/import|template|export` (مع فلترة الدور)؟ وما أعمدة النموذج
   المتوقعة (خصوصًا `zone`, `national_id`, `phone_2`, `issue_flag`)؟
2. **كشف التكرار**: هل يوجد (أو سيوجد) endpoint لكشف تشابه الأسماء
   (`/persons/duplicate-names`) بدل الحساب في المتصفح؟ وما حدود التشابه
   المعتمدة (نفس الاسم/اسم ناقص/إملاء)؟
3. **توحيد مسار الموقع**: هل سيتوفر `POST /locations/persons/{person_id}` أو
   `POST /locations/assignments/{assignment_id}` موحّد؟ حاليًا
   `/locations/boys/{boy_id}` و`/teachers/{teacher_id}` تأخذ assignment IDs
   بأسماء قديمة.
4. **رحلات الخدام**: هل ستُضاف `/servant-trips` و`/servant-trip-subscriptions`،
   أم نستخدم `/trips?target_type=teacher` و`/subscriptions` مع
   `teacher_assignment_id`؟
5. **افتقاد الخدام**: هل `/follow-ups` مع `subject_type=servant` هو البديل
   الرسمي الدائم لـ `/teacher-follow-ups`؟
6. **أسبقية الصلاحيات عند تعدد الـ assignments**: هل الاتحاد (union) صحيح، أم
   أن الصلاحية تتبع الـ assignment النشط فقط؟ وهل `SUPER_ADMIN` يتجاوز نطاق
   الكنيسة دائمًا؟
7. **إنهاء الارتباط مقابل الحذف**: هل `PATCH /user-assignments/{id}
   {is_active:false}` يمنع حذف الشخص إذا كان له سجلات؟ وهل `DELETE /persons/{id}`
   يرفض عند وجود سجلات (حضور/افتقاد/اشتراكات)؟
8. **`/groups` roster**: هل يمكن إضافة `person_id` و`gender` لصفوف الأولاد
   داخل المجموعة؟ الواجهة تحتاجهما لبعض الشاشات وعوضناهما بنداء `/persons`.
9. **`/auth/me.assignments`**: هل يمكن أن يحمل كل assignment حقل `role` كامل
   (`{id,name}`) بدل `role_id` فقط؟ حاليًا نبني الاسم من `/roles` أو من ترتيب
   الـ seed.
10. **`X-Assignment-Id`**: هل الباك اند يعتمد فعليًا على الهيدر لتحديد النطاق،
    أم أنه يتجاهله ويستخدم assignments الحساب كلها؟ نرسله احتياطًا.

---

## 7. خطة التنفيذ (الملفات)

- `src/lib/adapters.js` — التحويلات والشكل القانوني وبناء الدليل.
- `src/lib/endpoints.js` — كل الـ APIs + ترجمة الحدود القديمة.
- `src/context/AuthContext.jsx` — personId، assignments، assignment نشط، نطاق الفصول.
- `src/lib/roles.js` — أسبقية الأدوار + `makeCan`.
- `src/components/Guards.jsx` — `RequireAssignment` / `RequireClass` على assignments.
- `src/features/boys/*` — بحث قبل الإنشاء، فصل تعديل الشخص عن الـ assignment، flag.
- `src/features/teachers/*` — نفس النمط.
- `src/features/attendance/*` — `user_assignment_id`.
- `src/features/groups/*` — `teacher_assignment_id` ↔ `boy_assignment_id`.
- `src/features/followup/*`, `checks/*`, `tasks/*`, `myTrip/*`, `servantTrips/*`,
  `dashboard/*`, `profile/*`, `locations/*`, `reveal/*`, `notifications/*`.
- `src/router/AppRoutes.jsx` + `src/components/layout/navLinks.js` — معرّفات المسارات.

---

## 8. سجل جولة الإصلاح الأخيرة (ديسمبر 2026)

- **`vite.config.js`**: قائمة الـ proxy كانت لسه على `/boys` و`/teachers` (مش موجودين).
  أضفنا `/persons`, `/user-assignments`, `/roles`, `/trip-attendance`, `/teams`,
  `/team-members`, `/seed` وشلنا المسارات القديمة. من غير ده أي شاشة تعمل في dev
  هترجع 404 من Vite نفسه.
- **`TeacherAPI.create/update`**: كانا يبعتوا حمولة الفورم كما هي بدون تغليفها في
  `person`، فالتعديل ما كانش بيحفظ أي بيانات شخص. دلوقتي الشخص بيتحول عبر
  `toPersonBody/toPersonPatch` والتكليف (الفصل) بيتحدّث منفصل.
- **الملف الشخصي**: `/teachers/me` مش موجود. بقى `PersonAPI.get(personId)` +
  `PersonAPI.update(personId)`، والبيانات من `fullName/birthDate/...`.
  «آخر اعتراف» للقراءة فقط لأنه في `PersonResponse` ومش في `PersonUpdate`.
- **الحسابات (`UserDialog`)**: البحث والربط بقوا على صفوف التكليف canonical
  (`assignmentId`/`fullName`/`classId`)، والحساب بيتبعت مع `person_id`، مع
  `teacher_id`/`boy_id` (قيمهم assignment ids) عند حدود الـ API فقط لأنها لسه
  في `UserCreate`. `linkedLabel` بيحل الربط من `person_id` لو الحقلين فاضيين.
- **الإشعارات**: بقت تبعت `teacher_assignment_ids` (اسم الحقل في `SendCreate`).
- **الافتقاد الأداء**: فلتر الخادم بيبدأ من `myTeacherAssignmentId` بتاع الـ
  assignment النشط بدل `user.teacher_id`.
- **الرحلات/المسابقات/الحضانات**: كل الشاشات اللي كانت بتقرأ `boy_name`/`boy_id`
  من صفوف canonical اتظبطت (`BoyAccount`, `RegisterRecitation`, `TaskDues`,
  `RevealPage`, `VisitMapPage`, `ServantTripReports`).
- **`useBoyDrawer`**: بيترجم صفوف `/dashboard/*` القديمة لشكل canonical قبل ما
  يفتح `BoyProfileModal`.
- **فورم الخادم**: بقى فيه `nationalId` و`issue_flag`؛ وشلنا «آخر اعتراف» و«رابط
  الموقع» لأنهما مش موجودين في `PersonUpdate` (كانا بيتجاهلوا بصمت).
- **تنظيف**: حذف `BoyAccount_backup.jsx` (كان ملف بايتات تالف بيكسر الـ lint) و
  مكوّنات المجموعات الميتة (`AssignGame`, `AssignPanes`, `GroupCards`,
  `BoyMoveModal`) لأن `GroupsPage` بقى بيستخدم board واحد.

### المتبقي عند حدود الـ API فقط

`boy_id` / `teacher_id` لسه مذكورين في:
`src/lib/endpoints.js` و`src/lib/adapters.js` (ترجمة الـ wire)،
`src/features/profile/accountHelpers.js` + `UserDialog.jsx` (حقول `users`
القديمة)، `src/features/servantTrips/*` (شكل `summary` المحلي)، وشاشات
`/dashboard/*` و`/locations/map` اللي لسه بترجع أسماء قديمة من السيرفر.
مفيش أي شاشة بتبعت أو بتقرأ الأسماء دي من صفوف الدليل canonical.
