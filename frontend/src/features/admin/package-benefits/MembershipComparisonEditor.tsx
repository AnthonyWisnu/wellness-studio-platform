import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react'
import type { SiteItem, SiteSection } from '../../../shared/api'
import {
  DEFAULT_MEMBER_TITLE,
  DEFAULT_SINGLE_DESC,
  DEFAULT_SINGLE_TITLE,
  defaultSingleBenefits,
  splitMembershipFeatureItems,
} from '../../public/membership-benefits-utils'

type Props = {
  section: SiteSection
  onChange: (next: SiteSection) => void
  guestDays?: number
}

const MAX_TOTAL_ITEMS = 20

function buildItems(params: {
  singleTitle: string
  singleDesc: string
  memberTitle: string
  memberDesc: string
  singleItems: SiteItem[]
  memberItems: SiteItem[]
  hasCustomSingle: boolean
}): SiteItem[] {
  const result: SiteItem[] = []
  if (params.hasCustomSingle || params.singleTitle !== DEFAULT_SINGLE_TITLE || params.singleDesc !== DEFAULT_SINGLE_DESC) {
    result.push({
      title: params.singleTitle || DEFAULT_SINGLE_TITLE,
      body: params.singleDesc,
      caption: 'single_header',
      mediaId: null,
    })
  }
  if (params.memberTitle !== DEFAULT_MEMBER_TITLE || params.memberDesc.trim()) {
    result.push({
      title: params.memberTitle || DEFAULT_MEMBER_TITLE,
      body: params.memberDesc,
      caption: 'member_header',
      mediaId: null,
    })
  }
  for (const item of params.singleItems) {
    result.push({ ...item, caption: 'single', mediaId: null })
  }
  for (const item of params.memberItems) {
    result.push({ ...item, caption: '', mediaId: null })
  }
  return result.slice(0, MAX_TOTAL_ITEMS)
}

export function MembershipComparisonEditor({ section, onChange, guestDays = 7 }: Props) {
  const { singleHeader, memberHeader, singleItems, memberItems } = splitMembershipFeatureItems(section.items)
  const hasCustomSingle = Boolean(singleHeader || singleItems.length > 0)
  const displayedSingleItems = hasCustomSingle ? singleItems : defaultSingleBenefits(guestDays)

  const singleTitle = singleHeader?.title ?? DEFAULT_SINGLE_TITLE
  const singleDesc = singleHeader?.body ?? DEFAULT_SINGLE_DESC
  const memberTitle = memberHeader?.title ?? DEFAULT_MEMBER_TITLE
  const memberDesc = memberHeader?.body ?? ''

  const usedSlots = section.items.length
  const remainingSlots = Math.max(0, MAX_TOTAL_ITEMS - usedSlots)

  function commit(patch: {
    singleTitle?: string
    singleDesc?: string
    memberTitle?: string
    memberDesc?: string
    singleItems?: SiteItem[]
    memberItems?: SiteItem[]
    hasCustomSingle?: boolean
  }) {
    const nextSingleTitle = patch.singleTitle ?? singleTitle
    const nextSingleDesc = patch.singleDesc ?? singleDesc
    const nextMemberTitle = patch.memberTitle ?? memberTitle
    const nextMemberDesc = patch.memberDesc ?? memberDesc
    const nextSingleItems = patch.singleItems ?? displayedSingleItems
    const nextMemberItems = patch.memberItems ?? memberItems
    const nextHasCustomSingle = patch.hasCustomSingle ?? true

    onChange({
      ...section,
      items: buildItems({
        singleTitle: nextSingleTitle,
        singleDesc: nextSingleDesc,
        memberTitle: nextMemberTitle,
        memberDesc: nextMemberDesc,
        singleItems: nextSingleItems,
        memberItems: nextMemberItems,
        hasCustomSingle: nextHasCustomSingle,
      }),
    })
  }

  function swapList(list: SiteItem[], a: number, b: number) {
    const next = [...list]
    const tmp = next[a]
    next[a] = next[b]
    next[b] = tmp
    return next
  }

  return (
    <div className="comparison-editor-wrap">
      <div className="live-form-grid">
        <label>
          Judul bagian perbandingan
          <input
            maxLength={160}
            placeholder="Contoh: Pilih Ritme Latihan"
            value={section.title}
            onChange={(e) => onChange({ ...section, title: e.target.value })}
          />
        </label>
        <label>
          Subjudul bagian (opsional)
          <input
            maxLength={300}
            placeholder="Penjelasan singkat di bawah judul..."
            value={section.body}
            onChange={(e) => onChange({ ...section, body: e.target.value })}
          />
        </label>
      </div>

      <div className="comparison-editor-grid">
        {/* KARTU KIRI: KELAS SATUAN */}
        <div className="comparison-column-card">
          <div className="comparison-column-head">
            <div>
              <span className="saas-split-badge">
                <span className="saas-split-segment seg-ink">KARTU KIRI</span>
                <span className="saas-split-segment seg-slate">PER SESI</span>
              </span>
              <h4>Kartu Kelas Satuan</h4>
            </div>
            {!hasCustomSingle && (
              <span className="comparison-default-pill">Memakai isi bawaan (siap diedit)</span>
            )}
          </div>

          <label>
            Judul kartu kiri
            <input
              maxLength={160}
              value={singleTitle}
              onChange={(e) => commit({ singleTitle: e.target.value })}
            />
          </label>
          <label>
            Deskripsi singkat
            <textarea
              rows={2}
              maxLength={600}
              value={singleDesc}
              onChange={(e) => commit({ singleDesc: e.target.value })}
            />
          </label>

          <div className="live-form-grid">
            <label>
              Teks tombol
              <input
                maxLength={80}
                placeholder="Lihat Jadwal"
                value={section.label}
                onChange={(e) => onChange({ ...section, label: e.target.value })}
              />
            </label>
            <label>
              Tujuan tombol
              <select value={section.link} onChange={(e) => onChange({ ...section, link: e.target.value })}>
                <option value="">Bawaan (/jadwal)</option>
                <option value="/jadwal">Halaman Jadwal (/jadwal)</option>
                <option value="/membership">Halaman Paket (/membership)</option>
                <option value="/kontak">Halaman Kontak (/kontak)</option>
                <option value="/masuk">Halaman Masuk (/masuk)</option>
              </select>
            </label>
          </div>

          <div className="comparison-points-list">
            <div className="comparison-points-bar">
              <span>Poin keunggulan kartu kiri ({displayedSingleItems.length})</span>
              {hasCustomSingle && (
                <button
                  type="button"
                  className="button button-text"
                  onClick={() =>
                    commit({
                      singleTitle: DEFAULT_SINGLE_TITLE,
                      singleDesc: DEFAULT_SINGLE_DESC,
                      singleItems: defaultSingleBenefits(guestDays),
                    })
                  }
                >
                  <RotateCcw size={13} /> Reset bawaan
                </button>
              )}
            </div>

            {displayedSingleItems.map((item, idx) => (
              <div className="comparison-point-card" key={`single-${idx}`}>
                <div className="comparison-point-head">
                  <strong>Poin #{idx + 1}</strong>
                  <div className="comparison-point-tools">
                    <button
                      type="button"
                      className="admin-locker-tool-btn"
                      aria-label={`Naikkan poin kelas satuan ${idx + 1}`}
                      disabled={idx === 0}
                      onClick={() => commit({ singleItems: swapList(displayedSingleItems, idx - 1, idx) })}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="admin-locker-tool-btn"
                      aria-label={`Turunkan poin kelas satuan ${idx + 1}`}
                      disabled={idx === displayedSingleItems.length - 1}
                      onClick={() => commit({ singleItems: swapList(displayedSingleItems, idx, idx + 1) })}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="admin-locker-tool-btn danger"
                      aria-label={`Hapus poin kelas satuan ${idx + 1}`}
                      onClick={() =>
                        commit({ singleItems: displayedSingleItems.filter((_, at) => at !== idx) })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <input
                  required
                  maxLength={160}
                  placeholder="Judul poin (contoh: Akses Kelas Pemula)"
                  value={item.title}
                  onChange={(e) =>
                    commit({
                      singleItems: displayedSingleItems.map((row, at) =>
                        at === idx ? { ...row, title: e.target.value } : row,
                      ),
                    })
                  }
                />
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Penjelasan singkat..."
                  value={item.body}
                  onChange={(e) =>
                    commit({
                      singleItems: displayedSingleItems.map((row, at) =>
                        at === idx ? { ...row, body: e.target.value } : row,
                      ),
                    })
                  }
                />
              </div>
            ))}

            <button
              type="button"
              className="button button-outline"
              disabled={remainingSlots <= 0}
              onClick={() =>
                commit({
                  singleItems: [
                    ...displayedSingleItems,
                    { title: 'Keunggulan baru', body: '', caption: 'single', mediaId: null },
                  ],
                })
              }
            >
              <Plus size={14} /> Tambah Poin Kelas Satuan
            </button>
          </div>
        </div>

        {/* KARTU KANAN: MEMBERSHIP STUDIO */}
        <div className="comparison-column-card is-member">
          <div className="comparison-column-head">
            <div>
              <span className="saas-split-badge">
                <span className="saas-split-segment seg-ink">KARTU KANAN</span>
                <span className="saas-split-segment seg-blue">MEMBERSHIP</span>
              </span>
              <h4>Kartu Membership Studio</h4>
            </div>
          </div>

          <label>
            Judul kartu kanan
            <input
              maxLength={160}
              value={memberTitle}
              onChange={(e) => commit({ memberTitle: e.target.value })}
            />
          </label>
          <label>
            Deskripsi singkat (opsional)
            <textarea
              rows={2}
              maxLength={600}
              placeholder="Kosongkan untuk otomatis menampilkan kuota kelas dan akses tingkat dari Aturan Studio."
              value={memberDesc}
              onChange={(e) => commit({ memberDesc: e.target.value })}
            />
          </label>

          <div className="comparison-points-list">
            <div className="comparison-points-bar">
              <span>Daftar manfaat member ({memberItems.length})</span>
            </div>

            {memberItems.map((item, idx) => (
              <div className="comparison-point-card" key={`member-${idx}`}>
                <div className="comparison-point-head">
                  <strong>Manfaat #{idx + 1}</strong>
                  <div className="comparison-point-tools">
                    <button
                      type="button"
                      className="admin-locker-tool-btn"
                      aria-label={`Naikkan manfaat member ${idx + 1}`}
                      disabled={idx === 0}
                      onClick={() => commit({ memberItems: swapList(memberItems, idx - 1, idx) })}
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      type="button"
                      className="admin-locker-tool-btn"
                      aria-label={`Turunkan manfaat member ${idx + 1}`}
                      disabled={idx === memberItems.length - 1}
                      onClick={() => commit({ memberItems: swapList(memberItems, idx, idx + 1) })}
                    >
                      <ArrowDown size={13} />
                    </button>
                    <button
                      type="button"
                      className="admin-locker-tool-btn danger"
                      aria-label={`Hapus manfaat member ${idx + 1}`}
                      onClick={() =>
                        commit({ memberItems: memberItems.filter((_, at) => at !== idx) })
                      }
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
                <input
                  required
                  maxLength={160}
                  placeholder="Judul manfaat (contoh: Akses Semua Tingkat)"
                  value={item.title}
                  onChange={(e) =>
                    commit({
                      memberItems: memberItems.map((row, at) =>
                        at === idx ? { ...row, title: e.target.value } : row,
                      ),
                    })
                  }
                />
                <textarea
                  rows={2}
                  maxLength={1000}
                  placeholder="Penjelasan manfaat..."
                  value={item.body}
                  onChange={(e) =>
                    commit({
                      memberItems: memberItems.map((row, at) =>
                        at === idx ? { ...row, body: e.target.value } : row,
                      ),
                    })
                  }
                />
              </div>
            ))}

            <button
              type="button"
              className="button button-outline"
              disabled={remainingSlots <= 0}
              onClick={() =>
                commit({
                  memberItems: [
                    ...memberItems,
                    { title: 'Manfaat baru', body: '', caption: '', mediaId: null },
                  ],
                })
              }
            >
              <Plus size={14} /> Tambah Manfaat Membership
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
