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
  leadership:
    'ring-2 ring-[var(--brand-primary)] ring-offset-2 ring-offset-[var(--bg-surface)] bg-[var(--brand-primary-soft)] text-[var(--brand-primary-ink)]',
  head:
    'ring-2 ring-[var(--brand-teal)] ring-offset-2 ring-offset-[var(--bg-surface)] bg-[var(--brand-teal-soft)] text-[var(--brand-teal)]',
  deputy:
    'ring-2 ring-[var(--border-strong)] ring-offset-1 ring-offset-[var(--bg-surface)] bg-[var(--bg-subtle)] text-[var(--ink-primary)]',
  member:
    'border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]',
  advisor:
    'ring-2 ring-[var(--accent-gold)] ring-offset-1 ring-offset-[var(--bg-surface)] bg-[var(--accent-gold-soft)] text-[var(--accent-gold-ink)]',
};

const TIER_DOT_ACCENT: Record<MemberRankTier, string> = {
  leadership: 'bg-[var(--brand-primary)]',
  head: 'bg-[var(--brand-teal)]',
  deputy: 'bg-[var(--ink-secondary)]',
  member: 'bg-[var(--ink-tertiary)]',
  advisor: 'bg-[var(--accent-gold)]',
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
 * an accessible modal displaying rank-ordered avatar-dot clusters with full names (no emails exposed).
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
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[6px] border border-[var(--border-strong)] bg-[var(--brand-primary-soft)] px-4 py-2 text-sm font-semibold text-[var(--brand-primary-ink)] transition-colors hover:border-[var(--brand-primary)]"
      >
        {previewAvatars.length > 0 ? (
          <span className="flex -space-x-1.5" aria-hidden="true">
            {previewAvatars.map((person) =>
              person.avatarUrl ? (
                <img
                  key={person.id}
                  src={person.avatarUrl}
                  alt=""
                  className="h-6 w-6 rounded-full border-2 border-[var(--bg-surface)] object-cover"
                />
              ) : (
                <span
                  key={person.id}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-[var(--bg-surface)] bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-on-primary)]"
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
        <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-[var(--brand-primary-ink)]">
          {members.length}
        </span>
      </button>

      {isOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="club-members-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsOpen(false);
            }
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-hairline)] px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3
                    id="club-members-modal-title"
                    className="text-xl font-semibold tracking-tight text-[var(--ink-primary)]"
                  >
                    Thành viên Câu lạc bộ UET AI
                  </h3>
                  <span className="rounded-full bg-[var(--brand-primary-soft)] px-2.5 py-0.5 font-mono text-xs font-semibold text-[var(--brand-primary-ink)]">
                    {filteredMembers.length} thành viên
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                  Hiển thị nội bộ theo cấp bậc · Chạm vào ảnh đại diện để xem chức danh chi tiết
                </p>
              </div>
              <button
                type="button"
                aria-label="Đóng danh sách thành viên"
                onClick={() => setIsOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Department Filter Tabs */}
            {availableDepartmentFilters.length > 2 ? (
              <div className="flex flex-wrap gap-1.5 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-5 py-3 sm:px-6">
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
                      className={`inline-flex min-h-[36px] cursor-pointer items-center rounded-[6px] px-3 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--brand-primary)] text-[var(--brand-on-primary)]'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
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
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--brand-primary-soft)]/70 px-5 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  {selectedMember.avatarUrl ? (
                    <img
                      src={selectedMember.avatarUrl}
                      alt={selectedMember.fullName}
                      className="h-10 w-10 shrink-0 rounded-full border border-[var(--bg-surface)] object-cover"
                    />
                  ) : (
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-primary)] text-xs font-bold text-[var(--brand-on-primary)]">
                      {getInitials(selectedMember.fullName)}
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ink-primary)]">
                      {selectedMember.fullName}
                    </p>
                    <p className="text-xs font-medium text-[var(--brand-primary-ink)]">
                      {selectedMember.roleTitle}
                      {selectedMember.departmentName ? ` · ${selectedMember.departmentName}` : ''}
                    </p>
                    {selectedMember.bio ? (
                      <p className="mt-0.5 text-xs text-[var(--ink-secondary)]">
                        {selectedMember.bio}
                      </p>
                    ) : null}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="shrink-0 cursor-pointer rounded-[6px] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
                >
                  Ẩn
                </button>
              </div>
            ) : null}

            {/* Rank-ordered Avatar-Dot Clusters */}
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              {groupedByTier.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--ink-secondary)]">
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
                      <h4 className="text-xs font-bold tracking-wider text-[var(--ink-secondary)] uppercase">
                        {group.label}
                      </h4>
                      <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-xs font-semibold text-[var(--ink-secondary)]">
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
                            className={`group flex w-[96px] cursor-pointer flex-col items-center gap-1.5 rounded-[10px] p-2 text-center transition-colors sm:w-[108px] ${
                              isSelected
                                ? 'bg-[var(--brand-primary-soft)] ring-1 ring-[var(--brand-primary)]'
                                : 'hover:bg-[var(--bg-subtle)]'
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
                            <span className="w-full text-xs leading-snug font-medium text-[var(--ink-primary)]">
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
