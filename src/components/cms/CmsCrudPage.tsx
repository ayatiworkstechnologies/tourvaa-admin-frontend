"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LuSquarePen as Edit, LuPlus as Plus, LuPower as Power, LuTrash2 as Trash } from "react-icons/lu";

import ActionModal from "@/components/operations/ActionModal";
import StatusBadge from "@/components/operations/StatusBadge";
import ModuleWrapper from "@/components/common/ModuleWrapper";
import DataTable, { DataTableColumn } from "@/components/ui/DataTable";
import { CmsRecord, createCms, deleteCms, listCms, updateCms, updateCmsStatus } from "@/lib/api/services/cmsService";
import { useAuthContext } from "@/providers/AuthProvider";
import { useToast } from "@/hooks/useToast";
import { useConfirm } from "@/hooks/useConfirm";
import { getApiErrorMessage } from "@/lib/utils/errorHandler";

export type CmsField = {
  name: string;
  label: string;
  type?: "text" | "number" | "textarea" | "select";
  options?: { label: string; value: string }[];
};

type Props = {
  title: string;
  endpoint: string;
  requiredPermission: string;
  createPermission: string;
  editPermission: string;
  fields: CmsField[];
  columns: DataTableColumn<CmsRecord>[];
  topContent?: React.ReactNode;
  deletion?: { label: string; nameField: string };
};

export default function CmsCrudPage({
  title,
  endpoint,
  requiredPermission,
  createPermission,
  editPermission,
  fields,
  columns,
  topContent,
  deletion,
}: Props) {
  const toast = useToast();
  const { hasPermission, user } = useAuthContext();
  const { confirm, dialog } = useConfirm();
  const deleteLock = useRef(false);
  const [deleting, setDeleting] = useState(false);
  const canDelete = deletion && user?.role.slug === "super-admin";
  const [rows, setRows] = useState<CmsRecord[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<CmsRecord | null>(null);
  const [open, setOpen] = useState(false);

  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      const response = await listCms(endpoint, { page, limit: 10, search });
      setRows(response.items || response.data || []);
      setTotal(response.total || 0);
      setTotalPages(response.total_pages || 1);
    } catch {
      toast.error(`Could not load ${title.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  }, [endpoint, page, search, title, toast]);

  useEffect(() => {
    const timer = window.setTimeout(() => void fetchRows(), 200);
    return () => window.clearTimeout(timer);
  }, [fetchRows]);

  const submit = async (payload: Record<string, string | number>) => {
    setSaving(true);
    try {
      if (editing) {
        await updateCms(endpoint, editing.id, payload);
      } else {
        await createCms(endpoint, payload);
      }
      toast.success("Saved.");
      setOpen(false);
      setEditing(null);
      await fetchRows();
    } catch {
      toast.error("Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row: CmsRecord) => {
    if (!deletion || !canDelete || deleteLock.current) return;
    deleteLock.current = true;
    setDeleting(true);
    try {
      const name = String(row[deletion.nameField] || row.id);
      if (!await confirm({ title: `Delete ${deletion.label.toLowerCase()}?`, message: `Delete “${name}”? This action cannot be undone.`, confirmLabel: "Delete", danger: true })) return;
      await deleteCms(endpoint, row.id);
      toast.success(`${deletion.label} deleted successfully.`);
      if (rows.length === 1 && page > 1) setPage(page - 1);
      else await fetchRows();
    } catch (error) {
      toast.error(getApiErrorMessage(error));
    } finally {
      deleteLock.current = false;
      setDeleting(false);
    }
  };

  return (
    <ModuleWrapper title={title} requiredPermission={requiredPermission}>
      <div className="space-y-5">
        {topContent}
        <section className="flex flex-col gap-4 rounded-xl border border-dash-border bg-white p-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-dash-text">{title}</h2>
            <p className="mt-1 text-sm text-dash-muted">Create, edit, and disable foundational CMS data.</p>
          </div>
          {hasPermission(createPermission) && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-dash-brand px-4 py-2.5 text-sm font-bold text-white hover:bg-dash-brand-hover"
            >
              <Plus size={16} /> Add
            </button>
          )}
        </section>
        <DataTable
          ariaLabel={title}
          columns={[
            {
              key: "no",
              header: "No",
              className: "w-20 font-bold text-dash-muted",
              render: (_row, index) => (page - 1) * 10 + index + 1,
            },
            ...columns,
            { key: "status", header: "Status", render: (row) => <StatusBadge value={String(row.status || "")} /> },
          ]}
          rows={rows}
          loading={loading}
          page={page}
          pageSize={10}
          total={total}
          totalPages={totalPages}
          search={search}
          onSearchChange={(value) => {
            setSearch(value);
            setPage(1);
          }}
          onPageChange={setPage}
          actions={(row) => (
            <div className="flex items-center justify-end gap-2">
              {hasPermission(editPermission) && (
                <button
                  type="button"
                  onClick={() => {
                    setEditing(row);
                    setOpen(true);
                  }}
                  aria-label="Edit"
                  title="Edit"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-dash-border text-dash-muted transition-colors hover:bg-[#E7F5FF] hover:text-dash-brand-hover"
                >
                  <Edit size={15} />
                </button>
              )}
              {hasPermission(editPermission) && (
                <button
                  type="button"
                  onClick={() => {
                    const nextStatus = row.status === "active" || row.status === "published" ? "inactive" : "active";
                    void updateCmsStatus(endpoint, row.id, nextStatus).then(fetchRows);
                  }}
                  aria-label="Toggle status"
                  title="Toggle status"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-dash-border text-dash-muted transition-colors hover:bg-dash-bg"
                >
                  <Power size={15} />
                </button>
              )}
              {canDelete && (
                <button type="button" onClick={() => void remove(row)} disabled={deleting}
                  aria-label={`Delete ${String(row[deletion.nameField] || row.id)}`} title="Delete"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 disabled:opacity-50">
                  <Trash size={15} />
                </button>
              )}
            </div>
          )}
        />
      </div>
      {dialog}
      <ActionModal
        open={open}
        title={editing ? `Edit ${title}` : `Add ${title}`}
        fields={fields}
        saving={saving}
        initialValues={editing || undefined}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        onSubmit={submit}
      />
    </ModuleWrapper>
  );
}
