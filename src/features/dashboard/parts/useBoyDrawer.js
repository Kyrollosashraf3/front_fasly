import { useState } from 'react'

/**
 * Opens the shared boy profile modal from any dashboard row.
 *
 * Dashboard endpoints still answer with the legacy key names (`boy_id`,
 * `boy_name`); their ids already are assignment ids. The row is translated to
 * the canonical shape the modal reads so no screen has to know both.
 */
export function useBoyDrawer() {
  const [boy, setBoy] = useState(null)
  const open = (b) => {
    if (typeof b !== 'object' || b === null) {
      const assignmentId = Number(b)
      setBoy({ assignmentId, personId: null, fullName: `ولد #${b}`, classId: null })
      return
    }
    setBoy({
      assignmentId: b.assignmentId ?? b.boy_id ?? b.id ?? null,
      personId: b.personId ?? b.person_id ?? null,
      fullName: b.fullName ?? b.boy_name ?? b.person_name ?? '',
      classId: b.classId ?? b.class_id ?? null,
      gender: b.gender ?? '',
      phone: b.phone ?? '',
      phone2: b.phone2 ?? b.phone_2 ?? '',
      issueFlag: Boolean(b.issueFlag ?? b.issue_flag),
    })
  }
  return [boy, open, () => setBoy(null)]
}
