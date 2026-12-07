import { Checkbox, ChipSelect, Field, Input, Select, Textarea } from '../../components/ui/Field'
import { FATHERS, SKILLS } from '../../lib/constants'

/** The three parts a boy's name is filed by. */
const PARTS = [
  { label: 'الاسم', id: 'boy-name', placeholder: 'مينا' },
  { label: 'اسم الأب', id: 'boy-father-name', placeholder: 'فؤاد' },
  { label: 'اسم الجد', id: 'boy-grandfather-name', placeholder: 'سعيد' },
]

/** Every field of the boy form, bound to `form` through `set`. */
export function BoyFormFields({
  form,
  set,
  setForm,
  setNamePart,
  errors,
  classes,
  churches,
  showChurch,
  onChurchChange,
  servants,
  age,
  isEdit,
  nameNote,
  showServant = true,
  onSubmit,
}) {
  return (
    <form className="stack" onSubmit={onSubmit} noValidate>
      <div className="grid-2">
        <div className="name-parts">
          {PARTS.map((part, index) => (
            <Field
              key={part.id}
              label={part.label}
              required={index === 0 || !isEdit}
              htmlFor={part.id}
              error={errors[`name_${index}`]}
            >
              <Input
                id={part.id}
                placeholder={part.placeholder}
                value={form.name_parts[index]}
                error={errors[`name_${index}`]}
                onChange={setNamePart(index)}
              />
            </Field>
          ))}
        </div>

        {nameNote}

        <Field label="النوع" required htmlFor="boy-gender" error={errors.gender}>
          <Select id="boy-gender" value={form.gender} error={errors.gender} onChange={set('gender')}>
            <option value="">— اختر —</option>
            <option value="m">ولد</option>
            <option value="f">بنت</option>
          </Select>
        </Field>

        {showChurch && (
          <Field label="الكنيسة" required htmlFor="boy-church" error={errors.church_id}>
            <Select
              id="boy-church"
              value={form.church_id}
              error={errors.church_id}
              onChange={onChurchChange}
              searchable
              searchPlaceholder="ابحث باسم الكنيسة..."
            >
              <option value="">— اختر الكنيسة —</option>
              {churches.map((church) => (
                <option key={church.id} value={church.id}>
                  {church.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="تاريخ الميلاد" htmlFor="boy-birth" error={errors.birthDate} hint={age !== null ? `السن: ${age} سنة` : 'اختياري'}>
          <Input
            id="boy-birth"
            type="date"
            value={form.birthDate}
            error={errors.birthDate}
            onChange={set('birthDate')}
          />
        </Field>

        <Field label="الفصل" required htmlFor="boy-class" error={errors.classId}>
          <Select
            id="boy-class"
            value={form.classId}
            error={errors.classId}
            onChange={set('classId')}
            searchable
            searchPlaceholder="ابحث باسم الفصل..."
          >
            <option value="">— اختر الفصل —</option>
            {classes
              .filter((c) => !showChurch || (form.church_id && String(c.church_id) === form.church_id))
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </Select>
        </Field>

        {/* Filing a boy under a servant is the amin's job: a servant login
            never sees this, so he cannot clear or move the assignment. */}
        {showServant && (
          <Field
            label="الخادم"
            htmlFor="boy-servant"
            error={errors.teacherAssignmentId}
            hint="الخادم المسئول عن افتقاده"
          >
            <Select
              id="boy-servant"
              value={form.teacherAssignmentId}
              onChange={set('teacherAssignmentId')}
              searchable
              searchPlaceholder="ابحث باسم الخادم..."
            >
              <option value="">— من غير خادم —</option>
              {(servants || []).map((t) => (
                <option key={t.assignmentId} value={t.assignmentId}>
                  {t.fullName}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label="التليفون" htmlFor="boy-phone">
          <Input
            id="boy-phone"
            dir="ltr"
            placeholder="01012345678"
            value={form.phone}
            onChange={set('phone')}
          />
        </Field>

        <Field label="تليفون تاني" htmlFor="boy-phone2">
          <Input
            id="boy-phone2"
            dir="ltr"
            placeholder="01012345678"
            value={form.phone2}
            onChange={set('phone2')}
          />
        </Field>

        <Field label="المنطقة" htmlFor="boy-zone">
          <Input id="boy-zone" placeholder="شبرا" value={form.zone} onChange={set('zone')} />
        </Field>

        <Field label="أب الاعتراف" htmlFor="boy-father">
          <Select
            id="boy-father"
            value={form.fatherName}
            onChange={set('fatherName')}
            searchable
            searchPlaceholder="ابحث باسم أبونا..."
          >
            <option value="">— بدون —</option>
            {FATHERS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="الرقم القومى" htmlFor="boy-national">
          <Input
            id="boy-national"
            dir="ltr"
            inputMode="numeric"
            maxLength={20}
            placeholder="14 رقم"
            value={form.nationalId}
            onChange={set('nationalId')}
          />
        </Field>

        <Field label="المهارات" htmlFor="boy-skills" hint="اختار واحد أو أكتر؛ لو مش موجودة اختار «أخرى» واكتبها">
          <ChipSelect
            options={SKILLS}
            value={form.skills}
            ariaLabel="مهارات الولد"
            onChange={(v) => setForm((f) => ({ ...f, skills: v }))}
          />
        </Field>

        {(form.skills.includes('أخرى') || form.custom.trim()) && (
          <Field
            label="اكتب المهارة"
            htmlFor="boy-skill-custom"
            hint="ظهرت لأنك اخترت «أخرى» — بتتخزن في نفس عمود المهارات"
          >
            <Input
              id="boy-skill-custom"
              placeholder="مثال: خياطة"
              value={form.custom}
              onChange={set('custom')}
            />
          </Field>
        )}

        <Field label="آخر اعتراف" htmlFor="boy-visit">
          <Input
            id="boy-visit"
            type="date"
            max={new Date().toISOString().slice(0, 10)}
            value={form.lastVisitDate}
            onChange={set('lastVisitDate')}
          />
        </Field>
      </div>

      <Field label="العنوان بالتفصيل" htmlFor="boy-addr">
        <Input
          id="boy-addr"
          placeholder="12 شارع الترعة، شبرا الخيمة"
          value={form.address}
          onChange={set('address')}
        />
      </Field>

      <Field label="ملاحظات" htmlFor="boy-note">
        <Textarea
          id="boy-note"
          rows={3}
          maxLength={500}
          placeholder="أي معلومة مهمة عن الولد"
          value={form.note}
          onChange={set('note')}
        />
      </Field>

      <Checkbox
        label="محتاج متابعة (يظهر بعلامة حمرا في القوائم)"
        checked={form.issueFlag}
        onChange={set('issueFlag')}
      />
    </form>
  )
}
