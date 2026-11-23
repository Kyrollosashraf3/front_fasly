import { Tabs } from '../../components/ui/Toolbar'

export function FollowUpTypeToggle({ value, onChange }) {
  return (
    <div style={{ marginBottom: 'var(--sp-3)' }}>
      <Tabs
        value={value}
        onChange={onChange}
        options={[
          { value: 'boys', label: 'افتقاد الأولاد' },
          { value: 'teachers', label: 'افتقاد الخدام' },
        ]}
      />
    </div>
  )
}
