import { useMemo, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useModal } from '../../context/ModalContext'
import { usePageTitle } from '../../context/TitleContext'
import { useToast } from '../../context/ToastContext'
import { useQuery } from '../../hooks'
import { Badge } from '../../components/ui/Badge'
import { Button, IconButton } from '../../components/ui/Button'
import { Field, Input } from '../../components/ui/Field'
import { Icon } from '../../components/ui/Icon'
import { Modal } from '../../components/ui/Modal'
import { EmptyState, ErrorState, SkeletonRows } from '../../components/ui/States'
import { ReferenceAPI } from '../../lib/endpoints'
import { ImagesSection } from '../images/ImagesSection'
import './references.css'

const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,image/*'

/**
 * ReferencesPage — «مراجع»: nested folders with files, each folder shown only
 * to its chosen classes (a subfolder with no classes inherits its parent's).
 */
export default function ReferencesPage() {
  usePageTitle('مراجع')
  const { can, classes, user } = useAuth()
  const toast = useToast()
  const modal = useModal()
  const write = can.writeReferences(user)

  const [selectedId, setSelectedId] = useState(null)
  const [dialog, setDialog] = useState(null)

  const { data, loading, error, refetch } = useQuery(
    () => ReferenceAPI.list(),
    [],
  )
  const folders = data || []
  const selected = folders.find((row) => row.id === selectedId) || null

  const byId = useMemo(() => new Map(folders.map((row) => [row.id, row])), [folders])

  const tree = useMemo(() => {
    const children = new Map()
    const roots = []
    for (const folder of folders) {
      const parentKey =
        folder.parentId != null && byId.has(folder.parentId) ? folder.parentId : null
      if (parentKey == null) {
        roots.push(folder)
      } else {
        if (!children.has(parentKey)) children.set(parentKey, [])
        children.get(parentKey).push(folder)
      }
    }
    const build = (folder) => ({
      ...folder,
      children: (children.get(folder.id) || []).map(build),
    })
    return roots.map(build)
  }, [folders, byId])

  const trail = useMemo(() => {
    const list = []
    let current = selected
    while (current) {
      list.unshift(current)
      current = current.parentId != null ? byId.get(current.parentId) : null
    }
    return list
  }, [selected, byId])

  const children = selected
    ? folders.filter((row) => row.parentId === selected.id)
    : []

  const scopeLabel = (folder) =>
    folder.effectiveClassNames?.length
      ? folder.effectiveClassNames.join(' · ')
      : 'كل الفصول'

  const removeFolder = async (folder) => {
    const sure = await modal.confirm({
      title: 'حذف الفولدر؟',
      message: `«${folder.name}» وكل الفولدرات والملفات اللي جواه هيتشالوا.`,
      confirmLabel: 'حذف الفولدر',
    })
    if (!sure) return
    try {
      await ReferenceAPI.remove(folder.id)
      toast.success('اتحذف الفولدر.')
      if (selectedId === folder.id) setSelectedId(null)
      refetch()
    } catch (err) {
      toast.error(err)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <div className="page-head__sub">
            فولدرات وملفات «مراجع» — كل فولدر يظهر لمجموعة الفصول اللي تختارها.
          </div>
        </div>
        {write && (
          <Button
            variant="primary"
            icon={<Icon name="folder" size={16} />}
            onClick={() => setDialog({ mode: 'create', parentId: null })}
          >
            فولدر جديد
          </Button>
        )}
      </div>

      {loading && !data ? (
        <SkeletonRows rows={6} cols={3} />
      ) : error ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : folders.length === 0 ? (
        <EmptyState
          icon="folder"
          title="لسه مفيش فولدرات"
          message={
            write
              ? 'ابدأ بإنشاء فولدر زي «كتاب مقدس» وحدد الفصول اللي تشوفه.'
              : 'لسه مفيش مراجع متاحة لفصولك.'
          }
          action={
            write ? (
              <Button
                variant="primary"
                icon={<Icon name="plus" size={16} />}
                onClick={() => setDialog({ mode: 'create', parentId: null })}
              >
                فولدر جديد
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="refs-layout">
          <aside className="refs-side">
            <button
              type="button"
              className={`refs-tree__item${selected ? '' : ' is-active'}`}
              onClick={() => setSelectedId(null)}
            >
              <Icon name="folder" size={15} />
              <span>كل الفولدرات</span>
            </button>
            <TreeBranch
              nodes={tree}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          </aside>

          <section className="refs-main">
            {!selected ? (
              <>
                <h3 className="refs-title">الفولدرات الرئيسية</h3>
                <div className="refs-cards">
                  {tree.length === 0 && (
                    <p className="muted small">مفيش فولدرات ظاهرة.</p>
                  )}
                  {tree.map((folder) => (
                    <button
                      key={folder.id}
                      type="button"
                      className="refs-card"
                      onClick={() => setSelectedId(folder.id)}
                    >
                      <span className="refs-card__icon">
                        <Icon name="folder" size={22} />
                      </span>
                      <span className="refs-card__body">
                        <span className="refs-card__name">{folder.name}</span>
                        <span className="refs-card__meta">
                          <Badge kind="neutral">{scopeLabel(folder)}</Badge>
                          <span className="muted xsmall">
                            {folder.fileCount} ملف · {folder.children?.length || 0} فولدر فرعي
                          </span>
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="refs-breadcrumb">
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => setSelectedId(null)}
                  >
                    كل الفولدرات
                  </button>
                  {trail.map((folder) => (
                    <span key={folder.id} className="refs-breadcrumb__part">
                      <Icon name="chevronStart" size={12} />
                      <button
                        type="button"
                        className="btn-link"
                        onClick={() => setSelectedId(folder.id)}
                      >
                        {folder.name}
                      </button>
                    </span>
                  ))}
                </div>

                <div className="refs-head">
                  <div>
                    <h3 className="refs-title">{selected.name}</h3>
                    <div className="refs-badges">
                      <Badge kind="navy">{scopeLabel(selected)}</Badge>
                      {selected.classIds?.length === 0 && selected.parentId != null && (
                        <span className="muted xsmall">
                          وارث فصول الفولدر الأب
                        </span>
                      )}
                      {selected.createdByName && (
                        <span className="muted xsmall">
                          أنشأه: {selected.createdByName}
                        </span>
                      )}
                    </div>
                  </div>
                  {write && (
                    <div className="refs-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Icon name="plus" size={15} />}
                        onClick={() =>
                          setDialog({
                            mode: 'create',
                            parentId: selected.id,
                          })
                        }
                      >
                        فولدر فرعي
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={<Icon name="edit" size={15} />}
                        onClick={() =>
                          setDialog({ mode: 'edit', folder: selected })
                        }
                      >
                        تعديل
                      </Button>
                      <IconButton
                        danger
                        icon={<Icon name="trash" size={16} />}
                        label="حذف الفولدر"
                        onClick={() => removeFolder(selected)}
                      />
                    </div>
                  )}
                </div>

                {(children.length > 0 || write) && (
                  <div className="refs-subfolders">
                    <h4 className="refs-subtitle">الفولدرات الفرعية</h4>
                    {children.length === 0 ? (
                      <p className="muted small">مفيش فولدرات فرعية هنا.</p>
                    ) : (
                      <div className="refs-cards refs-cards--small">
                        {children.map((folder) => (
                          <button
                            key={folder.id}
                            type="button"
                            className="refs-card refs-card--small"
                            onClick={() => setSelectedId(folder.id)}
                          >
                            <span className="refs-card__icon">
                              <Icon name="folder" size={18} />
                            </span>
                            <span className="refs-card__body">
                              <span className="refs-card__name">{folder.name}</span>
                              <span className="muted xsmall">
                                {scopeLabel(folder)} · {folder.fileCount} ملف
                              </span>
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="refs-files">
                  <h4 className="refs-subtitle">الملفات</h4>
                  <ImagesSection
                    kind="folder"
                    targetId={selected.id}
                    accept={ACCEPT}
                    canUpload={write}
                    canDelete={write}
                    addLabel="رفع ملفات"
                    notePlaceholder="ملاحظة على الملف (اختياري)..."
                    emptyText="لسه مفيش ملفات في الفولدر ده."
                    onChanged={refetch}
                  />
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {dialog && (
        <FolderDialog
          dialog={dialog}
          folders={folders}
          classes={classes}
          onClose={() => setDialog(null)}
          onSaved={(saved) => {
            setDialog(null)
            refetch()
            if (saved?.id) setSelectedId(saved.id)
          }}
        />
      )}
    </>
  )
}

function TreeBranch({ nodes, selectedId, onSelect, depth = 0 }) {
  return (
    <ul className="refs-tree__list">
      {nodes.map((folder) => (
        <li key={folder.id}>
          <button
            type="button"
            className={`refs-tree__item${selectedId === folder.id ? ' is-active' : ''}`}
            style={{ paddingInlineStart: 10 + depth * 14 }}
            onClick={() => onSelect(folder.id)}
          >
            <Icon name="folder" size={15} />
            <span className="truncate">{folder.name}</span>
          </button>
          {folder.children?.length > 0 && (
            <TreeBranch
              nodes={folder.children}
              selectedId={selectedId}
              onSelect={onSelect}
              depth={depth + 1}
            />
          )}
        </li>
      ))}
    </ul>
  )
}

function FolderDialog({ dialog, folders, classes, onClose, onSaved }) {
  const toast = useToast()
  const editing = dialog.mode === 'edit'
  const folder = dialog.folder || null
  const parentId = editing ? null : dialog.parentId ?? null
  const parent = parentId != null ? folders.find((row) => row.id === parentId) : null

  const [name, setName] = useState(folder?.name || '')
  const [classIds, setClassIds] = useState(folder?.classIds || [])
  const [busy, setBusy] = useState(false)

  const toggle = (classId) =>
    setClassIds((current) =>
      current.map(Number).includes(Number(classId))
        ? current.filter((id) => Number(id) !== Number(classId))
        : [...current, Number(classId)],
    )

  const submit = async (event) => {
    event.preventDefault()
    if (!name.trim()) {
      toast.error('اكتب اسم الفولدر.')
      return
    }
    setBusy(true)
    try {
      const saved = editing
        ? await ReferenceAPI.update(folder.id, {
            name: name.trim(),
            classIds: classIds.map(Number),
          })
        : await ReferenceAPI.create({
            name: name.trim(),
            parentId,
            classIds: classIds.map(Number),
          })
      toast.success(editing ? 'اتعدل الفولدر.' : 'اتعمل الفولدر.')
      onSaved(saved)
    } catch (err) {
      toast.error(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={editing ? 'تعديل الفولدر' : parent ? `فولدر جوه «${parent.name}»` : 'فولدر جديد'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button variant="primary" type="submit" form="refs-folder-form" loading={busy}>
            {editing ? 'حفظ' : 'إنشاء'}
          </Button>
        </>
      }
    >
      <form id="refs-folder-form" className="refs-form" onSubmit={submit}>
        <Field label="اسم الفولدر" required htmlFor="refs-folder-name">
          <Input
            id="refs-folder-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="مثال: كتاب مقدس"
            autoFocus
          />
        </Field>

        <Field
          label="الفصول اللي تشوف الفولدر"
          hint={
            parent
              ? 'سيبها فاضية لو عايز الفولدر يورث فصول الفولدر الأب.'
              : 'اختار فصل واحد أو أكثر.'
          }
        >
          <div className="refs-chips">
            {(classes || []).map((cls) => {
              const on = classIds.map(Number).includes(Number(cls.id))
              return (
                <button
                  key={cls.id}
                  type="button"
                  className={`refs-chip${on ? ' is-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggle(cls.id)}
                >
                  {cls.name}
                </button>
              )
            })}
            {(classes || []).length === 0 && (
              <span className="muted small">مفيش فصول متاحة.</span>
            )}
          </div>
        </Field>
      </form>
    </Modal>
  )
}
