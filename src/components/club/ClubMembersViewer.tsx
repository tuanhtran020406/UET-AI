'use client';

import { useEffect, useMemo, useState } from 'react';
import { Users, X } from 'lucide-react';
import {
  DIRECTORY_DEPARTMENT_FILTERS,
  MEMBER_RANK_TIERS,
  type ClubDirectoryMember,
  type DirectoryDepartmentKey,
  type MemberRankTier,
} from '@/modules/club/member-directory';

type ClubMembersViewerProps = {
  members: ClubDirectoryMember[];
};

const TIER_RING_CLASSES: Record<MemberRankTier, string> = {
  leadership: 'ring-2 ring-[var(--brand-primary)] ring-offset-2 bg-[var(--brand-soft)] text-[var(--brand-primary-hover)]',
  head: 'ring-2 ring-sky-400 ring-offset-2 bg-sky-50 text-[#0369A1]',
  deputy: 'ring-2 ring-cyan-300 ring-offset-1 bg-cyan-50 text-cyan-800',
  member: 'border border-[#CBD5E1] bg-[#F1F5F9] text-[#334155]',
  advisor: 'ring-2 ring-amber-300 ring-offset-1 bg-amber-50 text-amber-800',
};

const TIER_DOT_ACCENT: Record<MemberRankTier, string> = {
  leadership: 'bg-[var(--brand-primary)]',
  head: 'bg-sky-500',
  deputy: 'bg-cyan-500',
  member: 'bg-slate-400',
  advisor: 'bg-amber-500',
};

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
}

/**
 * Logged-in-only club member directory viewer on `/gioi-thieu`.
 * Renders a compact trigger button with stacked mini-avatar dots and opens
 * an accessible modal displaying rank-ordered avatar-dot clusters with full names.
 */
export function ClubMembersViewer({ members }: ClubMembersViewerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeDept, setActiveDept] = useState<'all' | DirectoryDepartmentKey>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  const availableDepartmentFilters = useMemo(() => {
    const present = new Set(members.map((m) => m.departmentKey));
    return DIRECTORY_DEPARTMENT_FILTERS.filter(
      (item) => item.key === 'all' || present.has(item.key),
    );
  }, [members]);

  const filteredMembers = useMemo(() => {
    if (activeDept === 'all') return members;
    return members.filter((member) => member.departmentKey === activeDept);
  }, [members, activeDept]);

  const groupedByTier = useMemo(() => {
    return MEMBER_RANK_TIERS.map((tierMeta) => ({
      ...tierMeta,
      items: filteredMembers.filter((m) => m.tier === tierMeta.tier),
    })).filter((group) => group.items.length > 0);
  }, [filteredMembers]);

  const selectedMember = useMemo(
    () => filteredMembers.find((m) => m.id === selectedId) ?? null,
    [filteredMembers, selectedId],
  );

  const previewAvatars = members.slice(0, 4);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setActiveDept('all');
          setSelectedId(null);
          setIsOpen(true);
        }}
        className="inline-flex min-h-[44px] items-center gap-2.5 rounded-xl border border-sky-200 bg-[var(--brand-soft)]/70 px-4 py-2 text-sm font-semibold text-[var(--brand-primary-hover)] transition-colors hover:border-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
      >
        {previewAvatars.length > 0 ? (
          <span className="flex -space-x-1.5" aria-hidden="true">
            {previewAvatars.map((person) =>
              person.avatarUrl ? (
                <img
                  key={person.id}
                  src={person.avatarUrl}
                  alt=""
                  className="h-6 w-6 rounded-full border-2 border-white object-cover"
                />
              ) : (
                <span
                  key={person.id}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[var(--brand-primary)] text-[10px] font-bold text-white"
                >
                  {getInitials(person.fullName)}
                </span>
              ),
            )}
          </span>
        ) : (
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>Xem thành viên</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-[var(--brand-primary)]">
          {members.length}
        </span>
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="club-members-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-[#FFFFFF] shadow-xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="club-members-modal-title"
                    className="text-lg font-bold tracking-tight text-[#1E293B]"
                  >
                    Thành viên Câu lạc bộ UET AI
                  </h3>
                  <span className="rounded-full bg-[var(--brand-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-primary-hover)]">
                    {filteredMembers.length} thành viên
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#475569]">
                  Hiển thị nội bộ theo cấp bậc · Chạm vào ảnh đại diện để xem chức danh chi tiết
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng danh sách thành viên"
                onClick={() => setIsOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] text-[#475569] transition-colors hover:bg-[#F8FAFC] hover:text-[#1E293B]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Department Filter Tabs */}
            {availableDepartmentFilters.length > 2 ? (
              <div className="flex flex-wrap gap-1.5 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3 sm:px-6">
                {availableDepartmentFilters.map((filter) => {
                  const active = activeDept === filter.key;
                  return (
                    <button
                      key={filter.key}
                      type="button"
                      onClick={() => {
                        setActiveDept(filter.key);
                        setSelectedId(null);
                      }}
                      className={`inline-flex min-h-[36px] items-center rounded-lg px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--brand-primary)] text-white'
                          : 'border border-[#E2E8F0] bg-white text-[#475569] hover:border-sky-200 hover:text-[#1E293B]'
                      }`}
                    >
                      {filter.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Selected Member Detail Strip */}
            {selectedMember ? (
              <div className="flex items-center justify-between gap-3 border-b border-sky-100 bg-[var(--brand-soft)]/50 px-5 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedMember.avatarUrl ? (
                    <img
                      src={selectedMember.avatarUrl}
                      alt={selectedMember.fullName}
                      className="h-10 w-10 shrink-0 rounded-full border border-white object-cover shadow-xs"
                    />
                  ) : (
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-xs font-bold text-white">
                      {getInitials(selectedMember.fullName)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1E293B]">{selectedMember.fullName}</p>
                    <p className="text-xs font-medium text-[var(--brand-primary-hover)]">
                      {selectedMember.roleTitle}
                      {selectedMember.departmentName ? ` · ${selectedMember.departmentName}` : ''}
                    </p>
                    {selectedMember.bio ? (
                      <p className="mt-0.5 text-xs text-[#475569]">{selectedMember.bio}</p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-[#475569] hover:bg-white hover:text-[#1E293B]"
                >
                  Ẩn
                </button>
              </div>
            ) : null}

            {/* Rank-ordered Avatar-Dot Clusters */}
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              {groupedByTier.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#475569]">
                  Chưa có thành viên nào được cập nhật trong nhóm này.
                </p>
              ) : (
                groupedByTier.map((group) => (
                  <div key={group.tier} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-2 w-2 rounded-full ${TIER_DOT_ACCENT[group.tier]}`}
                      />
                      <h4 className="text-xs font-bold tracking-wider text-[#475569] uppercase">
                        {group.label}
                      </h4>
                      <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                        {group.items.length}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-3">
                      {group.items.map((person) => {
                        const isSelected = selectedId === person.id;
                        return (
                          <button
                            key={person.id}
                            type="button"
                            onClick={() =>
                              setSelectedId((prev) => (prev === person.id ? null : person.id))
                            }
                            title={`${person.fullName} — ${person.roleTitle}${person.departmentName ? ` (${person.departmentName})` : ''}`}
                            className={`group flex w-[96px] flex-col items-center gap-1.5 rounded-xl p-2 text-center transition-colors sm:w-[108px] ${
                              isSelected
                                ? 'bg-[var(--brand-soft)]/80 ring-1 ring-[var(--brand-primary)]'
                                : 'hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span
                              className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-xs font-bold transition-transform group-hover:scale-105 ${TIER_RING_CLASSES[person.tier]}`}
                            >
                              {person.avatarUrl ? (
                                <img
                                  src={person.avatarUrl}
                                  alt={person.fullName}
                                  loading="lazy"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span>{getInitials(person.fullName)}</span>
                              )}
                            </span>
                            <span className="w-full text-xs leading-snug font-medium text-[#1E293B]">
                              {person.fullName}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
