import { NextResponse } from 'next/server';
import type { z } from 'zod';
import { AuthError, requireEditorOrAdmin } from '@/modules/auth/guards';

type StatusErrorLike = Error & { status: number };

function isStatusError(error: unknown): error is StatusErrorLike {
  return (
    error instanceof Error &&
    'status' in error &&
    typeof (error as { status: unknown }).status === 'number' &&
    [400, 404, 409].includes((error as { status: number }).status)
  );
}

/**
 * Maps CMS route errors (`AuthError`, validation/not-found/conflict errors) into JSON `NextResponse`.
 */
export function handleCmsRouteError(error: unknown, fallbackMessage: string): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json(
      { ok: false, error: error.message, code: error.code },
      { status: error.status },
    );
  }

  if (isStatusError(error)) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }

  return NextResponse.json({ ok: false, error: fallbackMessage }, { status: 500 });
}

/**
 * Safely parses a JSON request body, returning a 400 response when malformed.
 */
export async function parseCmsJsonBody(
  request: Request,
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  try {
    const data = await request.json();
    return { ok: true, data };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, error: 'Dữ liệu JSON không hợp lệ' },
        { status: 400 },
      ),
    };
  }
}

/**
 * Validates a raw JSON payload against a Zod schema, returning a 400 response with issues on failure.
 */
export function parseCmsPayload<T>(
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  rawBody: unknown,
  fallbackMessage: string,
): { ok: true; data: T } | { ok: false; response: NextResponse } {
  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: parsed.error.issues[0]?.message ?? fallbackMessage,
          issues: parsed.error.issues,
        },
        { status: 400 },
      ),
    };
  }

  return { ok: true, data: parsed.data };
}

type CmsCollectionConfig<TRecord, TCreate extends Record<string, unknown>, TListKey extends string, TItemKey extends string> = {
  listKey: TListKey;
  itemKey: TItemKey;
  listAll: () => Promise<TRecord[]>;
  createSchema: z.ZodType<TCreate, z.ZodTypeDef, unknown>;
  createItem: (input: TCreate) => Promise<TRecord>;
  onCreated?: (item: TRecord) => void | Promise<void>;
  messages: {
    listError: string;
    createInvalid: string;
    createError: string;
  };
};

/**
 * Builds `GET` (list) and `POST` (create) handlers for a CMS collection endpoint.
 */
export function createCmsCollectionHandlers<
  TRecord,
  TCreate extends Record<string, unknown>,
  TListKey extends string,
  TItemKey extends string,
>(config: CmsCollectionConfig<TRecord, TCreate, TListKey, TItemKey>) {
  async function GET(): Promise<NextResponse> {
    try {
      await requireEditorOrAdmin();
      const items = await config.listAll();
      return NextResponse.json(
        { ok: true, [config.listKey]: items },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    } catch (error) {
      return handleCmsRouteError(error, config.messages.listError);
    }
  }

  async function POST(request: Request): Promise<NextResponse> {
    try {
      await requireEditorOrAdmin();
      const jsonResult = await parseCmsJsonBody(request);
      if (!jsonResult.ok) {
        return jsonResult.response;
      }

      const parsed = parseCmsPayload(
        config.createSchema,
        jsonResult.data,
        config.messages.createInvalid,
      );
      if (!parsed.ok) {
        return parsed.response;
      }

      const item = await config.createItem(parsed.data);
      if (config.onCreated) {
        try {
          await config.onCreated(item);
        } catch {
          // Non-blocking best-effort hook
        }
      }
      return NextResponse.json({ ok: true, [config.itemKey]: item }, { status: 201 });
    } catch (error) {
      return handleCmsRouteError(error, config.messages.createError);
    }
  }

  return { GET, POST };
}

type CmsItemConfig<TRecord, TPatch extends Record<string, unknown>, TItemKey extends string> = {
  itemKey: TItemKey;
  getById: (id: string) => Promise<TRecord | null>;
  patchSchema: z.ZodType<TPatch, z.ZodTypeDef, unknown>;
  updateItem: (input: TPatch & { id: string }) => Promise<TRecord>;
  deleteById: (id: string) => Promise<boolean>;
  messages: {
    notFound: string;
    getError: string;
    patchInvalid: string;
    patchError: string;
    deleteError: string;
  };
};

/**
 * Builds `GET`, `PATCH`, and `DELETE` handlers for a CMS `[id]` item endpoint.
 */
export function createCmsItemHandlers<
  TRecord,
  TPatch extends Record<string, unknown>,
  TItemKey extends string,
>(config: CmsItemConfig<TRecord, TPatch, TItemKey>) {
  async function GET(
    _request: Request,
    context: { params: Promise<{ id: string }> },
  ): Promise<NextResponse> {
    try {
      await requireEditorOrAdmin();
      const { id } = await context.params;
      const item = await config.getById(id);

      if (!item) {
        return NextResponse.json(
          { ok: false, error: config.messages.notFound },
          { status: 404 },
        );
      }

      return NextResponse.json(
        { ok: true, [config.itemKey]: item },
        { status: 200, headers: { 'Cache-Control': 'no-store' } },
      );
    } catch (error) {
      return handleCmsRouteError(error, config.messages.getError);
    }
  }

  async function PATCH(
    request: Request,
    context: { params: Promise<{ id: string }> },
  ): Promise<NextResponse> {
    try {
      await requireEditorOrAdmin();
      const { id } = await context.params;
      const jsonResult = await parseCmsJsonBody(request);
      if (!jsonResult.ok) {
        return jsonResult.response;
      }

      const parsed = parseCmsPayload(
        config.patchSchema,
        jsonResult.data,
        config.messages.patchInvalid,
      );
      if (!parsed.ok) {
        return parsed.response;
      }

      const item = await config.updateItem({ ...parsed.data, id });
      return NextResponse.json({ ok: true, [config.itemKey]: item }, { status: 200 });
    } catch (error) {
      return handleCmsRouteError(error, config.messages.patchError);
    }
  }

  async function DELETE(
    _request: Request,
    context: { params: Promise<{ id: string }> },
  ): Promise<NextResponse> {
    try {
      await requireEditorOrAdmin();
      const { id } = await context.params;
      const deleted = await config.deleteById(id);

      if (!deleted) {
        return NextResponse.json(
          { ok: false, error: config.messages.notFound },
          { status: 404 },
        );
      }

      return NextResponse.json({ ok: true }, { status: 200 });
    } catch (error) {
      return handleCmsRouteError(error, config.messages.deleteError);
    }
  }

  return { GET, PATCH, DELETE };
}
