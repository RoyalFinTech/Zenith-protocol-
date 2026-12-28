import { describe, expect, it } from 'vitest';
import { adminPermissionForRoute, hasAdminPermission } from '../src/middleware/admin-auth.js';

describe('admin role-based permissions', () => {
  it('grants the super admin all known permissions', () => {
    for (const permission of [
      'session.read','dashboard.read','members.read','members.financial.read','members.manage','purchases.read','revenue.read',
      'withdrawals.read','withdrawals.manage','matrix.read','blockchain.read',
      'audit.read','security.manage','staff.read','staff.manage','alerts.read','alerts.manage'
    ] as const) expect(hasAdminPermission('super_admin', permission)).toBe(true);
  });

  it('limits support staff to member support reads', () => {
    expect(hasAdminPermission('support','members.read')).toBe(true);
    expect(hasAdminPermission('support','members.financial.read')).toBe(false);
    expect(hasAdminPermission('admin','members.financial.read')).toBe(true);
    expect(hasAdminPermission('compliance','members.financial.read')).toBe(true);
    expect(hasAdminPermission('support','purchases.read')).toBe(true);
    expect(hasAdminPermission('support','withdrawals.manage')).toBe(false);
    expect(hasAdminPermission('support','revenue.read')).toBe(false);
    expect(hasAdminPermission('support','audit.read')).toBe(false);
  });

  it('allows finance to manage withdrawals but not staff security', () => {
    expect(hasAdminPermission('finance','withdrawals.manage')).toBe(true);
    expect(hasAdminPermission('finance','revenue.read')).toBe(true);
    expect(hasAdminPermission('finance','security.manage')).toBe(false);
    expect(hasAdminPermission('finance','members.read')).toBe(false);
    expect(hasAdminPermission('finance','members.financial.read')).toBe(false);
  });

  it('keeps compliance read-only across financial and evidence records', () => {
    expect(hasAdminPermission('compliance','revenue.read')).toBe(true);
    expect(hasAdminPermission('compliance','members.financial.read')).toBe(true);
    expect(hasAdminPermission('compliance','blockchain.read')).toBe(true);
    expect(hasAdminPermission('compliance','audit.read')).toBe(true);
    expect(hasAdminPermission('compliance','withdrawals.manage')).toBe(false);
  });

  it('denies unknown routes and protects every withdrawal mutation route', () => {
    expect(adminPermissionForRoute('GET','/not-a-route')).toBeNull();
    expect(adminPermissionForRoute('GET','/chain-health')).toBe('blockchain.read');
    expect(adminPermissionForRoute('GET','/chain-address/0x0000000000000000000000000000000000000000/history')).toBe('blockchain.read');
    expect(adminPermissionForRoute('GET','/transactions')).toBe('transactions.read');
    expect(adminPermissionForRoute('GET','/notifications')).toBe('notifications.read');
    expect(adminPermissionForRoute('POST','/notifications')).toBe('notifications.manage');
    expect(adminPermissionForRoute('GET','/support-messages')).toBe('support.read');
    expect(adminPermissionForRoute('GET','/support-messages/123e4567-e89b-12d3-a456-426614174000/attachments/123e4567-e89b-12d3-a456-426614174001')).toBe('support.read');
    expect(adminPermissionForRoute('PATCH','/support-messages/id')).toBe('support.manage');
    expect(adminPermissionForRoute('POST','/support-messages/id/reply')).toBe('support.manage');
    expect(adminPermissionForRoute('GET','/chain-monitor/history')).toBe('blockchain.read');
    expect(adminPermissionForRoute('GET','/alerts')).toBe('alerts.read');
    expect(adminPermissionForRoute('GET','/alert-assignees')).toBe('alerts.manage');
    expect(adminPermissionForRoute('PATCH','/alerts/alert-id')).toBe('alerts.manage');
    expect(adminPermissionForRoute('PATCH','/withdrawals/abc/status')).toBe('withdrawals.manage');
    expect(adminPermissionForRoute('POST','/withdrawals/abc/complete')).toBe('withdrawals.manage');
    expect(adminPermissionForRoute('GET','/withdrawals')).toBe('withdrawals.read');
  });

  it('reserves member suspension and reactivation for Super Admin only', () => {
    expect(adminPermissionForRoute('GET','/users')).toBe('members.read');
    expect(adminPermissionForRoute('GET','/users/member-123')).toBe('members.read');
    expect(adminPermissionForRoute('PATCH','/users/member-123/access')).toBe('members.manage');
    expect(hasAdminPermission('super_admin','members.manage')).toBe(true);
    expect(hasAdminPermission('admin','members.manage')).toBe(false);
    expect(hasAdminPermission('support','members.manage')).toBe(false);
    expect(hasAdminPermission('support','alerts.read')).toBe(true);
    expect(hasAdminPermission('support','alerts.manage')).toBe(false);
    expect(hasAdminPermission('finance','members.manage')).toBe(false);
  });

  it('reserves staff management endpoints for super admins', () => {
    expect(adminPermissionForRoute('GET','/staff')).toBe('staff.read');
    expect(adminPermissionForRoute('PATCH','/staff/abc')).toBe('staff.manage');
    expect(adminPermissionForRoute('GET','/staff/audit')).toBe('staff.read');
    expect(hasAdminPermission('support','staff.read')).toBe(false);
    expect(hasAdminPermission('finance','staff.manage')).toBe(false);
    expect(hasAdminPermission('super_admin','staff.manage')).toBe(true);
  });

  it('keeps operations focused on operational records and denies audit or revenue access', () => {
    expect(hasAdminPermission('operations','purchases.read')).toBe(true);
    expect(hasAdminPermission('operations','withdrawals.read')).toBe(true);
    expect(hasAdminPermission('operations','blockchain.read')).toBe(true);
    expect(hasAdminPermission('operations','transactions.read')).toBe(true);
    expect(hasAdminPermission('operations','notifications.read')).toBe(true);
    expect(hasAdminPermission('support','transactions.read')).toBe(false);
    expect(hasAdminPermission('support','support.manage')).toBe(true);
    expect(hasAdminPermission('finance','support.read')).toBe(false);
    expect(hasAdminPermission('operations','notifications.read')).toBe(true);
    expect(hasAdminPermission('operations','revenue.read')).toBe(false);
    expect(hasAdminPermission('operations','members.financial.read')).toBe(false);
    expect(hasAdminPermission('operations','audit.read')).toBe(false);
    expect(hasAdminPermission('operations','withdrawals.manage')).toBe(false);
    expect(hasAdminPermission('operations','alerts.manage')).toBe(true);
  });

  it('does not let general dashboard access imply sensitive financial access', () => {
    for (const role of ['support','operations'] as const) {
      expect(hasAdminPermission(role,'dashboard.read')).toBe(true);
      expect(hasAdminPermission(role,'purchases.read')).toBe(true);
      expect(hasAdminPermission(role,'revenue.read')).toBe(false);
    }
    expect(hasAdminPermission('support','withdrawals.read')).toBe(false);
    expect(hasAdminPermission('operations','withdrawals.read')).toBe(true);
    expect(hasAdminPermission('finance','revenue.read')).toBe(true);
    expect(hasAdminPermission('compliance','revenue.read')).toBe(true);
  });

  it('keeps the admin role read-only for operational data', () => {
    expect(hasAdminPermission('admin','members.read')).toBe(true);
    expect(hasAdminPermission('admin','withdrawals.read')).toBe(true);
    expect(hasAdminPermission('admin','withdrawals.manage')).toBe(false);
    expect(hasAdminPermission('admin','staff.read')).toBe(false);
  });

  it('restricts credential changes to the super admin', () => {
    expect(adminPermissionForRoute('PATCH','/credentials')).toBe('security.manage');
    expect(hasAdminPermission('admin','security.manage')).toBe(false);
  });
});
