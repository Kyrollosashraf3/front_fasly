import { SearchSelect } from './SearchSelect'

/**
 * The «كل الفرق» picker. Renders nothing until the class actually has teams,
 * so screens that never used teams look exactly as they did.
 */
export function TeamFilter({ filter, style }) {
  if (!filter || !filter.options.length) return null
  return (
    <SearchSelect
      value={filter.teamId}
      onChange={filter.setTeamId}
      options={filter.options}
      placeholder="كل الفرق"
      searchPlaceholder="ابحث باسم الفريق..."
      ariaLabel="اختيار الفريق"
      style={style || { minWidth: 170 }}
    />
  )
}
