import { Field, Input, Select } from '../../components/ui/Field'

/**
 * NewPersonFields — بيانات شخص مش موجود في الشعب.
 *
 * نفس الحقول في شاشتين (حجز ميعاد / تسجيل اعتراف): الحفظ في `persons`،
 * والفصل اختياري — لو مش متاح بيتساب بدون تعيين ويتعين بعدين من الشعب.
 */
export default function NewPersonFields({ value, onChange, classes = [] }) {
  const set = (key) => (event) => onChange({ ...value, [key]: event.target.value })

  return (
    <div className="visit-newperson">
      <div className="visit-panel__grid">
        <Field label="الاسم بالكامل" required>
          <Input
            value={value.fullName}
            onChange={set('fullName')}
            placeholder="مثال: مينا سامح فؤاد"
            maxLength={255}
          />
        </Field>
        <Field label="التليفون">
          <Input
            dir="ltr"
            value={value.phone}
            onChange={set('phone')}
            placeholder="01xxxxxxxxx"
            inputMode="tel"
          />
        </Field>
        <Field label="هاتف بديل">
          <Input
            dir="ltr"
            value={value.phone2}
            onChange={set('phone2')}
            inputMode="tel"
          />
        </Field>
        <Field label="تاريخ الميلاد">
          <Input type="date" value={value.birthDate} onChange={set('birthDate')} />
        </Field>
        <Field label="النوع">
          <Select value={value.gender} onChange={set('gender')}>
            <option value="m">ذكر</option>
            <option value="f">أنثى</option>
          </Select>
        </Field>
        <Field label="المنطقة">
          <Input value={value.zone} onChange={set('zone')} maxLength={255} />
        </Field>
        <Field label="العنوان">
          <Input value={value.address} onChange={set('address')} />
        </Field>
        <Field label="الرقم القومي">
          <Input
            dir="ltr"
            value={value.nationalId}
            onChange={set('nationalId')}
            maxLength={20}
          />
        </Field>
        <Field label="الفصل" hint="اختياري — لو متاح">
          <Select value={value.classId} onChange={set('classId')}>
            <option value="">بدون فصل — يتعين بعدين</option>
            {classes.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="ملاحظة">
          <Input value={value.note} onChange={set('note')} />
        </Field>
      </div>
      <p className="visit-note">
        الشخص بيتحفظ في الشعب كولد. لو الفصل مش متاح دلوقتي، بيتحفظ بياناته بس
        وتعينه له بعدين من صفحة الشعب.
      </p>
    </div>
  )
}
