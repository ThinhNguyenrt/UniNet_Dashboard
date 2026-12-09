import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { roleNavigationConfig, roleDefaultRoutes, isPathAllowedForRole } from '../src/data/navigation.ts';
import { safeNotificationTarget } from '../src/utils/notification-targets.ts';
import { getLastActivePath } from '../src/utils/navigation-history.ts';

test('Sidebar navigation removes Kiểm duyệt dự án for both Admin and Moderator while preserving verification and specializations', () => {
  const adminNav = roleNavigationConfig.admin;
  assert.equal(adminNav.find((item) => item.id === 'admin-project-moderation'), undefined);
  assert.equal(adminNav.find((item) => item.path === '/admin/project-moderation'), undefined);
  assert.equal(adminNav.some((item) => item.label === 'Kiểm duyệt dự án'), false);

  // Retained items
  assert.ok(adminNav.find((item) => item.id === 'admin-project-verifications' && item.label === 'Thẩm định dự án'));
  assert.ok(adminNav.find((item) => item.id === 'admin-specializations'));
  assert.ok(adminNav.find((item) => item.id === 'admin-student-verifications'));
  assert.ok(adminNav.find((item) => item.id === 'admin-partner-verifications'));
  assert.ok(adminNav.find((item) => item.id === 'admin-community-posts'));

  const moderatorNav = roleNavigationConfig.moderator;
  assert.equal(moderatorNav.find((item) => item.id === 'moderator-projects'), undefined);
  assert.equal(moderatorNav.find((item) => item.path === '/moderator/projects'), undefined);
  assert.equal(moderatorNav.some((item) => item.label === 'Kiểm duyệt dự án'), false);
  assert.equal(roleDefaultRoutes.moderator, '/moderator/community-posts');
});

test('Old project moderation URLs are blocked from saved history and notification targets', () => {
  assert.equal(isPathAllowedForRole('/admin/project-moderation', 'admin'), false);
  assert.equal(isPathAllowedForRole('/admin/project-moderation/123', 'admin'), false);
  assert.equal(isPathAllowedForRole('/moderator/projects', 'moderator'), false);
  assert.equal(isPathAllowedForRole('/moderator/projects/123', 'moderator'), false);

  assert.equal(safeNotificationTarget('/admin/project-moderation', 'admin'), null);
  assert.equal(safeNotificationTarget('/moderator/projects', 'moderator'), null);

  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.localStorage = globalThis.sessionStorage;

  try {
    store.set('uninet_last_active_path', '/admin/project-moderation');
    assert.equal(getLastActivePath('admin'), '/admin/users');

    store.set('uninet_last_active_path', '/moderator/projects');
    assert.equal(getLastActivePath('moderator'), '/moderator/community-posts');
  } finally {
    delete globalThis.sessionStorage;
    delete globalThis.localStorage;
  }
});

test('Removed moderation screens, services, and endpoints are no longer present in src', () => {
  assert.equal(fs.existsSync(path.resolve('src/pages/moderator/ProjectsPage.tsx')), false);
  assert.equal(fs.existsSync(path.resolve('src/services/project-moderation.service.ts')), false);
  assert.equal(fs.existsSync(path.resolve('src/types/project-moderation.ts')), false);

  const appContent = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
  assert.match(appContent, /Chức năng kiểm duyệt dự án đã được gỡ bỏ\./);
  assert.doesNotMatch(appContent, /ModeratorProjectsPage/);

  const sidebarContent = fs.readFileSync(path.resolve('src/components/layout/Sidebar.tsx'), 'utf-8');
  assert.doesNotMatch(sidebarContent, /admin-project-moderation/);
  assert.doesNotMatch(sidebarContent, /moderator-projects/);
  assert.doesNotMatch(sidebarContent, /project\.review/);
});
