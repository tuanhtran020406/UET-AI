'use client';

import { useState, type Dispatch, type SetStateAction } from 'react';
import { Plus, Save, Trash2 } from 'lucide-react';
import { ImageUploader } from '@/components/cms/ImageUploader';
import { cmsInputClass, cmsTextareaClass } from '@/components/cms/cms-utils';
import type { ClubFaqRecord, PartnerRecord } from '@/modules/club/schemas';

type CollectionHandlers = {
  isBusy: boolean;
  submitCollectionItem: <T extends { id: string }>(
    baseEndpoint: string,
    itemKey: string,
    payload: Record<string, unknown>,
    id: string | undefined,
    onSaved: (saved: T) => void,
    successMsg: string,
  ) => Promise<void>;
  deleteCollectionItem: (
    baseEndpoint: string,
    id: string,
    onDeleted: () => void,
    label: string,
  ) => Promise<void>;
};

export function FaqsManagementTab({
  faqs,
  setFaqs,
  isBusy,
  submitCollectionItem,
  deleteCollectionItem,
}: CollectionHandlers & {
  faqs: ClubFaqRecord[];
  setFaqs: Dispatch<SetStateAction<ClubFaqRecord[]>>;
}) {
  const [faqForm, setFaqForm] = useState<Omit<ClubFaqRecord, 'id'> & { id?: string }>({
    question: '',
    answerMd: '',
    sortOrder: faqs.length,
    isPublished: true,
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">Danh sách FAQ</h3>
          <button
            type="button"
            onClick={() =>
              setFaqForm({
                question: '',
                answerMd: '',
                sortOrder: faqs.length,
                isPublished: true,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </div>
        {faqs.map((faq) => (
          <div
            key={faq.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3"
          >
            <button
              type="button"
              onClick={() => setFaqForm(faq)}
              className="min-w-0 flex-1 text-left"
            >
              <p className="line-clamp-2 text-sm font-semibold text-[var(--ink-primary)]">{faq.question}</p>
              <p className="text-xs text-[var(--ink-secondary)]">
                Thứ tự {faq.sortOrder} · {faq.isPublished ? 'Hiển thị' : 'Ẩn'}
              </p>
            </button>
            <button
              type="button"
              aria-label={`Xóa câu hỏi ${faq.question}`}
              onClick={() =>
                deleteCollectionItem(
                  '/api/cms/faqs',
                  faq.id,
                  () => setFaqs((prev) => prev.filter((item) => item.id !== faq.id)),
                  'FAQ',
                )
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitCollectionItem<ClubFaqRecord>(
            '/api/cms/faqs',
            'faq',
            {
              question: faqForm.question.trim(),
              answerMd: faqForm.answerMd.trim(),
              sortOrder: Number(faqForm.sortOrder) || 0,
              isPublished: faqForm.isPublished,
            },
            faqForm.id,
            (saved) => {
              setFaqs((prev) =>
                prev.some((f) => f.id === saved.id)
                  ? prev.map((f) => (f.id === saved.id ? saved : f))
                  : [...prev, saved],
              );
              setFaqForm(saved);
            },
            'Đã lưu FAQ thành công.',
          );
        }}
        className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7"
      >
        <h3 className="text-base font-bold text-[var(--ink-primary)]">
          {faqForm.id ? 'Chỉnh sửa FAQ' : 'Thêm FAQ mới'}
        </h3>
        <input
          type="text"
          required
          value={faqForm.question}
          onChange={(e) => setFaqForm((p) => ({ ...p, question: e.target.value }))}
          placeholder="Câu hỏi *"
          className={cmsInputClass}
        />
        <textarea
          rows={5}
          required
          value={faqForm.answerMd}
          onChange={(e) => setFaqForm((p) => ({ ...p, answerMd: e.target.value }))}
          placeholder="Câu trả lời (hỗ trợ Markdown) *"
          className={cmsTextareaClass}
        />
        <div className="flex flex-wrap items-center gap-4">
          <input
            type="number"
            min={0}
            value={faqForm.sortOrder}
            onChange={(e) =>
              setFaqForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
            }
            className={`${cmsInputClass} max-w-[140px]`}
          />
          <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
            <input
              type="checkbox"
              checked={faqForm.isPublished}
              onChange={(e) => setFaqForm((p) => ({ ...p, isPublished: e.target.checked }))}
              className="h-4 w-4"
            />
            <span>Xuất bản công khai</span>
          </label>
        </div>
        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{faqForm.id ? 'Cập nhật FAQ' : 'Thêm FAQ'}</span>
        </button>
      </form>
    </div>
  );
}

export function PartnersManagementTab({
  partners,
  setPartners,
  isBusy,
  submitCollectionItem,
  deleteCollectionItem,
}: CollectionHandlers & {
  partners: PartnerRecord[];
  setPartners: Dispatch<SetStateAction<PartnerRecord[]>>;
}) {
  const [partnerForm, setPartnerForm] = useState<Omit<PartnerRecord, 'id'> & { id?: string }>({
    name: '',
    partnerType: 'enterprise',
    logoUrl: null,
    websiteUrl: '',
    description: '',
    sortOrder: partners.length,
    isActive: true,
  });

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 lg:col-span-5">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[var(--ink-primary)]">Danh sách đối tác</h3>
          <button
            type="button"
            onClick={() =>
              setPartnerForm({
                name: '',
                partnerType: 'enterprise',
                logoUrl: null,
                websiteUrl: '',
                description: '',
                sortOrder: partners.length,
                isActive: true,
              })
            }
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[var(--brand-primary)] px-3 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </div>
        {partners.map((partner) => (
          <div
            key={partner.id}
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3"
          >
            <button
              type="button"
              onClick={() => setPartnerForm(partner)}
              className="min-w-0 flex-1 text-left"
            >
              <p className="truncate text-sm font-semibold text-[var(--ink-primary)]">{partner.name}</p>
              <p className="truncate text-xs text-[var(--ink-secondary)]">
                {partner.partnerType} · {partner.isActive ? 'Đang hợp tác' : 'Ẩn'}
              </p>
            </button>
            <button
              type="button"
              aria-label={`Xóa đối tác ${partner.name}`}
              onClick={() =>
                deleteCollectionItem(
                  '/api/cms/partners',
                  partner.id,
                  () => setPartners((prev) => prev.filter((item) => item.id !== partner.id)),
                  partner.name,
                )
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--status-danger)] hover:bg-[var(--status-danger-soft)]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitCollectionItem<PartnerRecord>(
            '/api/cms/partners',
            'partner',
            {
              name: partnerForm.name.trim(),
              partnerType: partnerForm.partnerType.trim() || 'enterprise',
              logoUrl: partnerForm.logoUrl,
              websiteUrl: partnerForm.websiteUrl?.trim() || null,
              description: partnerForm.description?.trim() || null,
              sortOrder: Number(partnerForm.sortOrder) || 0,
              isActive: partnerForm.isActive,
            },
            partnerForm.id,
            (saved) => {
              setPartners((prev) =>
                prev.some((pt) => pt.id === saved.id)
                  ? prev.map((pt) => (pt.id === saved.id ? saved : pt))
                  : [...prev, saved],
              );
              setPartnerForm(saved);
            },
            'Đã lưu thông tin đối tác.',
          );
        }}
        className="space-y-4 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 lg:col-span-7"
      >
        <h3 className="text-base font-bold text-[var(--ink-primary)]">
          {partnerForm.id ? 'Chỉnh sửa đối tác' : 'Thêm đối tác mới'}
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={partnerForm.name}
            onChange={(e) => setPartnerForm((p) => ({ ...p, name: e.target.value }))}
            placeholder="Tên đối tác *"
            className={cmsInputClass}
          />
          <input
            type="text"
            value={partnerForm.partnerType}
            onChange={(e) => setPartnerForm((p) => ({ ...p, partnerType: e.target.value }))}
            placeholder="Loại đối tác (enterprise / academic / community)"
            className={cmsInputClass}
          />
          <input
            type="url"
            value={partnerForm.websiteUrl ?? ''}
            onChange={(e) => setPartnerForm((p) => ({ ...p, websiteUrl: e.target.value }))}
            placeholder="Website (https://...)"
            className={cmsInputClass}
          />
          <input
            type="number"
            min={0}
            value={partnerForm.sortOrder}
            onChange={(e) =>
              setPartnerForm((p) => ({ ...p, sortOrder: Number(e.target.value) || 0 }))
            }
            placeholder="Thứ tự"
            className={cmsInputClass}
          />
        </div>
        <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-medium text-[var(--ink-primary)]">
          <input
            type="checkbox"
            checked={partnerForm.isActive}
            onChange={(e) => setPartnerForm((p) => ({ ...p, isActive: e.target.checked }))}
            className="h-4 w-4"
          />
          <span>Hiển thị trên trang Đối tác</span>
        </label>
        <ImageUploader
          label="Logo đối tác"
          folder="partners"
          visibility="public"
          value={partnerForm.logoUrl}
          onChange={(logoUrl) => setPartnerForm((p) => ({ ...p, logoUrl }))}
        />
        <textarea
          rows={3}
          value={partnerForm.description ?? ''}
          onChange={(e) => setPartnerForm((p) => ({ ...p, description: e.target.value }))}
          placeholder="Mô tả hợp tác"
          className={cmsTextareaClass}
        />
        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-primary)] px-5 text-sm font-semibold text-white hover:bg-[var(--brand-primary-hover)]"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{partnerForm.id ? 'Cập nhật đối tác' : 'Thêm đối tác'}</span>
        </button>
      </form>
    </div>
  );
}
