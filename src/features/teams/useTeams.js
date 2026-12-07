import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { DirectoryAPI, TeamAPI, TeamMemberAPI } from '../../lib/endpoints'

/**
 * Teams page state: the class's teams, who is in each, and the mutations.
 * `create`/`rename`/`remove`/members are managers only (the API enforces it
 * too; a servant just reads).
 */
export function useTeams() {
  const { user, can, classes, classReady } = useAuth()
  const toast = useToast()

  const canWrite = can.writeTeams(user)

  const [classId, setClassId] = useState('')
  const [busyId, setBusyId] = useState(null)

  const effectiveClassId =
    classId || (classReady && classes[0] ? String(classes[0].id) : '')

  useEffect(() => {
    if (!classReady || !classes.length) return
    if (!classId || !classes.some((c) => String(c.id) === String(classId))) {
      setClassId(String(classes[0].id))
    }
  }, [classReady, classes, classId])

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

  const peopleCount =
    (data?.directory || []).filter(
      (row) => String(row.classId) === String(effectiveClassId),
    ).length

  /** The class's boys and servants who are not in this team yet. */
  const candidatesFor = (team) => {
    const taken = new Set(team.members.map((member) => member.assignmentId))
    return (data?.directory || [])
      .filter((row) => String(row.classId) === String(effectiveClassId))
      .filter((row) => ['user', 'teacher', 'admin'].includes(row.roleName))
      .filter((row) => !taken.has(row.assignmentId))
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

  const createTeam = (name) =>
    run(
      'create',
      () => TeamAPI.create({ name, classId: Number(effectiveClassId) }),
      `اتعمل فريق «${name}».`,
    )

  const renameTeam = (team, name) =>
    run(
      `rename-${team.teamId}`,
      () => TeamAPI.update(team.teamId, { name }),
      `اتغير اسم الفريق لـ «${name}».`,
    )

  const removeTeam = (team) =>
    run(
      `delete-${team.teamId}`,
      () => TeamAPI.remove(team.teamId),
      `اتحذف فريق «${team.name}».`,
    )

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
    canWrite,
    classId: effectiveClassId,
    setClassId,
    teams,
    peopleCount,
    loading,
    error,
    refetch,
    busyId,
    candidatesFor,
    createTeam,
    renameTeam,
    removeTeam,
    addMember,
    removeMember,
  }
}
