import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetUser = vi.fn();
const mockMaybeSingle = vi.fn();
const mockSingle = vi.fn();
const mockDeleteEq = vi.fn();
const mockDeleteUser = vi.fn();

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      getUser: mockGetUser,
      admin: { deleteUser: mockDeleteUser },
    },
    from: (table: string) => {
      if (table === "profiles") {
        return {
          select: () => ({ eq: () => ({ maybeSingle: mockMaybeSingle }) }),
          delete: () => ({ eq: mockDeleteEq }),
        };
      }
      if (table === "tenants") {
        return {
          select: () => ({ eq: () => ({ single: mockSingle }) }),
          delete: () => ({ eq: mockDeleteEq }),
        };
      }
      return { delete: () => ({ eq: mockDeleteEq }) };
    },
  }),
}));

import { DELETE, POST } from "../src/app/api/admin/tenants/route";

describe("/api/admin/tenants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
  });

  it("rejects unauthenticated DELETE with 401", async () => {
    const req = new Request("http://localhost/api/admin/tenants", {
      method: "DELETE",
      body: JSON.stringify({ tenantId: "t1" }),
    });
    const res = await DELETE(req);
    expect(res.status).toBe(401);
  });

  it("rejects non-ADMIN POST with 403", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
    mockMaybeSingle.mockResolvedValue({ data: { role: "TEACHER" } });
    const req = new Request("http://localhost/api/admin/tenants", {
      method: "POST",
      headers: { Authorization: "Bearer tok" },
      body: JSON.stringify({ workspaceName: "A", teacherName: "B", email: "b@c.com" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
  });

  it("deletes child tables, tenant, and auth user for ADMIN", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: "admin1" } }, error: null });
    mockMaybeSingle.mockResolvedValue({ data: { role: "ADMIN" } });
    mockSingle.mockResolvedValue({ data: { teacher_user_id: "u-teacher" }, error: null });
    mockDeleteEq.mockResolvedValue({ error: null });
    mockDeleteUser.mockResolvedValue({ error: null });

    const req = new Request("http://localhost/api/admin/tenants", {
      method: "DELETE",
      headers: { Authorization: "Bearer tok" },
      body: JSON.stringify({ tenantId: "t1" }),
    });
    const res = await DELETE(req);
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(mockDeleteEq).toHaveBeenCalledTimes(14); // 11 child tables + purge audit_logs (2x) + tenants
    expect(mockDeleteUser).toHaveBeenCalledWith("u-teacher");
  });
});
