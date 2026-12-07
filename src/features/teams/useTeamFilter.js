import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '../../hooks'
import { TeamAPI, TeamMemberAPI } from '../../lib/endpoints'

/**
 * The «كل الفرق» filter shared by الشعب / الحضور / الافتقاد.
 *
 * It answers three things: the class's teams (the options), the chosen team,
 * and the assignment ids inside it — `memberIds` is null while no team is
 * picked, so a caller can tell "no filter" from "empty team".
 */
export function useTeamFilter(classId) {
  const [teamId, setTeamId] = useState('')

  const key = classId ? String(classId) : ''

  useEffect(() => {
    setTeamId('')
  }, [key])

  const { data: teams } = useQuery(
    () => TeamAPI.list({ classId: key }),
    [key],
    { enabled: Boolean(key) },
  )

  const { data: members } = useQuery(
    () => (teamId ? TeamMemberAPI.list({ teamId }) : Promise.resolve([])),
    [teamId],
    { enabled: Boolean(teamId) },
  )

  const options = useMemo(
    () => (teams || []).map((team) => ({ value: String(team.teamId), label: team.name })),
    [teams],
  )

  // A plain sorted array: `useQuery` keys on JSON, and a Set would always
  // stringify to `{}` — so the array is what the pages depend on.
  const ids = useMemo(() => {
    if (!teamId || members == null) return null
    return (members || [])
      .map((row) => row.assignmentId)
      .sort((a, b) => a - b)
  }, [teamId, members])

  const memberIds = useMemo(() => (ids ? new Set(ids) : null), [ids])

  const active = (teams || []).find((team) => String(team.teamId) === String(teamId)) || null

  return {
    options,
    teamId,
    setTeamId: (value) => setTeamId(value == null ? '' : String(value)),
    active,
    ids,
    memberIds,
    /** True once a team is picked and its roster has loaded. */
    ready: Boolean(teamId) && members != null,
  }
}
