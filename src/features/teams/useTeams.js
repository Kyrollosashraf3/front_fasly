import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { DirectoryAPI, TeamAPI, TeamMemberAPI } from '../../lib/endpoints'

/**
 * «الفرق» page state: the class's teams, who is in each, and the mutations.
 *
 * `create`/`rename`/`remove`/members are managers only (the API enforces it
 * too; a servant just reads). An amin who answers for several classes picks
 * the class here, and again inside «فريق جديد».
 */
export function useTeams() {
  const { user, can, classes, classReady, canPickClass } = useAuth()
  const toast = useToast()

  const canWrite = can.writeTeams(user)

  const [classId, setClassId] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [busyId, setBusyId] = useState(null)

  const effectiveClassId =
    classId || (classReady && classes[0] ? String(classes[0].id) : '')

  useEffect(() => {
    if (!classReady || !classes.length) return
    if (!classId || !classes.some((c) => String(c.id) === String(classId))) {
      setClassId(String(classes[0].id))
    }
  }, [classReady, classes, classId])

  // Switching class closes the open team (it belongs to the old one).
  useEffect(() => {
    setSelectedId('')
  }, [effectiveClassId])

  const { data, loading, error, refetch } = useQuery(
    async () => {
      const teams = await TeamAPI.list({ classId: effectiveClassId })
      const [members, directory] = await Promise.all([
        Promise.all(
          teams.map((team) =>
            TeamMemberAPI.list({ teamId: team.teamId }).catch(() => []),
          ),
        ),
        DirectoryAPI.all().catch(() => []),
      ])
      const byTeam = {}
      teams.forEach((team, index) => {
        byTeam[team.teamId] = members[index]
      })
      return { teams, byTeam, directory }
    },
    [effectiveClassId],
    { enabled: Boolean(classReady && effectiveClassId) },
  )

  const teams = useMemo(
    () =>
      (data?.teams || []).map((team) => ({
        ...team,
        members: data.byTeam[team.teamId] || [],
      })),
    [data],
  )

  const selectedTeam =
    teams.find((team) => String(team.teamId) === String(selectedId)) || null

  const peopleCount =
    (data?.directory || []).filter(
      (row) => String(row.classId) === String(effectiveClassId),
    ).length

  /**
   * Assignment ids already placed in *any* team of this class (including the
   * current one). Used to separate "never teamed" boys/servants from those
   * already sitting in another team.
   */
  const allTeamedIds = useMemo(() => {
    const ids = new Set()
    for (const team of data?.teams || []) {
      for (const member of data?.byTeam?.[team.teamId] || []) {
        ids.add(member.assignmentId)
      }
    }
    return ids
  }, [data])

  /**
   * The class's boys and servants who are not in *any* team yet.
   * `memberType` is 'boy' or 'teacher' (the detail view's tab).
   */
  const candidatesFor = (team, memberType = 'boy') => {
    if (!team) return []
    const wanted = memberType === 'teacher' ? ['teacher', 'admin'] : ['user']
    return (data?.directory || [])
      .filter((row) => String(row.classId) === String(effectiveClassId))
      .filter((row) => wanted.includes(row.roleName))
      .filter((row) => !allTeamedIds.has(row.assignmentId))
      .map((row) => ({
        value: String(row.assignmentId),
        label: row.fullName,
        hint: row.roleName === 'user' ? 'ولد' : 'خادم',
      }))
  }

  /**
   * Boys/servants who are already in another team (not this one) — offered
   * only on demand so one person can belong to several teams.
   */
  const otherTeamCandidates = (team, memberType = 'boy') => {
    if (!team) return []
    const inThisTeam = new Set(team.members.map((member) => member.assignmentId))
    const wanted = memberType === 'teacher' ? ['teacher', 'admin'] : ['user']
    return (data?.directory || [])
      .filter((row) => String(row.classId) === String(effectiveClassId))
      .filter((row) => wanted.includes(row.roleName))
      .filter((row) => allTeamedIds.has(row.assignmentId))
      .filter((row) => !inThisTeam.has(row.assignmentId))
      .map((row) => ({
        value: String(row.assignmentId),
        label: row.fullName,
        hint: row.roleName === 'user' ? 'ولد' : 'خادم',
      }))
  }

  const run = async (key, action, message) => {
    if (busyId != null) return false
    setBusyId(key)
    try {
      await action()
      toast.success(message)
      refetch()
      return true
    } catch (err) {
      toast.error(err.message || 'حصلت مشكلة.')
      return false
    } finally {
      setBusyId(null)
    }
  }

  const createTeam = async (name, targetClassId = effectiveClassId) => {
    const ok = await run(
      'create',
      () => TeamAPI.create({ name, classId: Number(targetClassId) }),
      `اتعمل فريق «${name}».`,
    )
    if (ok && String(targetClassId) !== String(effectiveClassId)) {
      setClassId(String(targetClassId))
    }
    return ok
  }

  const renameTeam = (team, name) =>
    run(
      `rename-${team.teamId}`,
      () => TeamAPI.update(team.teamId, { name }),
      `اتغير اسم الفريق لـ «${name}».`,
    )

  const removeTeam = async (team) => {
    const ok = await run(
      `delete-${team.teamId}`,
      () => TeamAPI.remove(team.teamId),
      `اتحذف فريق «${team.name}».`,
    )
    if (ok) setSelectedId('')
    return ok
  }

  const addMember = (team, assignmentId) =>
    run(
      `add-${team.teamId}`,
      () => TeamMemberAPI.add(team.teamId, Number(assignmentId)),
      'اتضاف للفريق.',
    )

  const removeMember = (team, member) =>
    run(
      `member-${member.id}`,
      () => TeamMemberAPI.remove(member.id),
      `اتشال ${member.fullName} من الفريق.`,
    )

  return {
    classes,
    canPickClass,
    canWrite,
    classId: effectiveClassId,
    setClassId,
    teams,
    selectedTeam,
    selectedId,
    selectTeam: (teamId) => setSelectedId(teamId == null ? '' : String(teamId)),
    peopleCount,
    loading,
    error,
    refetch,
    busyId,
    candidatesFor,
    otherTeamCandidates,
    createTeam,
    renameTeam,
    removeTeam,
    addMember,
    removeMember,
  }
}
